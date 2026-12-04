import type { Notification, Prisma } from "../generated/prisma/client";
import { prisma } from "../utils/prisma";
import type {
  CreateTaskInput,
  TasksQueryInput,
  UpdateTaskInput,
} from "../validators/task.validator";
import { getTeamAccessContext } from "./team-permission.service";
import { createNotificationService } from "./notification.service";

async function isTeamMember(userId: string, teamId: string) {
  const membership = await prisma.teamMember.findUnique({
    where: {
      teamId_userId: {
        teamId,
        userId,
      },
    },
  });

  return membership !== null;
}

async function canManageTasks(userId: string, teamId: string) {
  const access = await getTeamAccessContext(teamId, userId);
  return access?.isTeamAdmin || access?.role === "MANAGER";
}

type TeamTaskEvent = "TASK_CREATED" | "TASK_UPDATED" | "TASK_DELETED";

async function notifyUnassignedTeam(
  tx: Prisma.TransactionClient,
  task: { teamId: string; title: string },
  actorId: string,
  eventType: TeamTaskEvent,
  excludedUserIds: string[] = [],
): Promise<Notification[]> {
  const team = await tx.team.findUnique({
    where: { id: task.teamId },
    select: {
      adminId: true,
      members: { select: { userId: true } },
    },
  });

  if (!team) return [];

  const eventText: Record<TeamTaskEvent, { title: string; verb: string }> = {
    TASK_CREATED: { title: "Task created", verb: "created" },
    TASK_UPDATED: { title: "Task updated", verb: "updated" },
    TASK_DELETED: { title: "Task deleted", verb: "deleted" },
  };

  const recipients = new Set([
    team.adminId,
    ...team.members.map((member) => member.userId),
  ]);
  const excluded = new Set([actorId, ...excludedUserIds]);
  const notifications: Notification[] = [];

  for (const recipientId of recipients) {
    if (excluded.has(recipientId)) continue;

    notifications.push(
      await createNotificationService(
        {
          recipientId,
          actorId,
          eventType,
          title: eventText[eventType].title,
          body: `Task "${task.title}" was ${eventText[eventType].verb} in your team.`,
          targetPath: `/app/teams/${task.teamId}/tasks`,
        },
        tx,
      ),
    );
  }

  return notifications;
}

async function getAccessibleTask(id: string, userId: string) {
  return prisma.task.findFirst({
    where: {
      id,
      team: {
        OR: [
          { adminId: userId },
          {
            members: {
              some: {
                userId,
              },
            },
          },
        ],
      },
    },
    include: {
      team: {
        select: {
          id: true,
          name: true,
        },
      },
      assignee: {
        select: {
          id: true,
          username: true,
          avatarUrl: true,
        },
      },
    },
  });
}

export async function createTaskService(userId: string, data: CreateTaskInput) {
  const team = await prisma.team.findUnique({
    where: { id: data.teamId },
    select: { id: true },
  });

  if (!team) {
    return {
      success: false as const,
      reason: "TEAM_NOT_FOUND" as const,
    };
  }

  const canManage = await canManageTasks(userId, data.teamId);

  if (!canManage) {
    return {
      success: false as const,
      reason: "NO_TASK_PERMISSION" as const,
    };
  }

  if (data.assigneeId) {
    const assignee = await prisma.user.findUnique({
      where: { id: data.assigneeId },
      select: { id: true },
    });

    if (!assignee) {
      return {
        success: false as const,
        reason: "ASSIGNEE_NOT_FOUND" as const,
      };
    }

    const assigneeIsMember = await isTeamMember(data.assigneeId, data.teamId);

    if (!assigneeIsMember) {
      return {
        success: false as const,
        reason: "INVALID_ASSIGNEE" as const,
      };
    }
  }

  const { task, notifications } = await prisma.$transaction(async (tx) => {
    const task = await tx.task.create({
      data: {
        title: data.title,
        description: data.description,
        status: data.status ?? "TODO",
        deadline: data.deadline ? new Date(data.deadline) : null,
        teamId: data.teamId,
        assigneeId: data.assigneeId ?? null,
        createdById: userId,
      },
    });

    const notifications: Notification[] = [];

    if (task.assigneeId) {
      if (task.assigneeId !== userId) {
        notifications.push(
          await createNotificationService(
            {
              recipientId: task.assigneeId,
              actorId: userId,
              eventType: "TASK_ASSIGNED",
              title: "New task assigned",
              body: `You were assigned "${task.title}".`,
              targetPath: "/app/tasks",
            },
            tx,
          ),
        );
      }
    } else {
      notifications.push(
        ...(await notifyUnassignedTeam(tx, task, userId, "TASK_CREATED")),
      );
    }

    return { task, notifications };
  });

  return { success: true as const, task, notifications };
}

export async function getTasksService(userId: string, query: TasksQueryInput) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const skip = (page - 1) * limit;

  const where = {
    team: {
      OR: [
        { adminId: userId },
        {
          members: {
            some: {
              userId,
            },
          },
        },
      ],
    },
    status: query.status,
    teamId: query.teamId,
    assigneeId: query.assigneeId,
    deadline: {
      gte: query.deadlineFrom ? new Date(query.deadlineFrom) : undefined,
      lte: query.deadlineTo ? new Date(query.deadlineTo) : undefined,
    },
    OR: query.search
      ? [
          {
            title: {
              contains: query.search,
              mode: "insensitive" as const,
            },
          },
          {
            description: {
              contains: query.search,
              mode: "insensitive" as const,
            },
          },
        ]
      : undefined,
  };

  const [tasks, total, teamAccess] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: [
        query.sort
          ? { [query.sort]: query.order ?? "asc" }
          : { createdAt: "desc" },
        { id: "asc" },
      ],
      skip,
      take: limit,
      include: {
        team: {
          select: {
            id: true,
            name: true,
          },
        },
        assignee: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    }),
    prisma.task.count({ where }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        administeredTeams: {
          select: {
            id: true,
            name: true,
          },
        },
        memberships: {
          select: {
            role: true,
            team: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const administeredTeamIds = new Set(
    (teamAccess?.administeredTeams ?? []).map((team) => team.id),
  );
  const teams = [
    ...(teamAccess?.administeredTeams ?? []).map((team) => ({
      id: team.id,
      name: team.name,
      role: null,
      isTeamAdmin: true,
    })),
    ...(teamAccess?.memberships ?? [])
      .filter((membership) => !administeredTeamIds.has(membership.team.id))
      .map((membership) => ({
        id: membership.team.id,
        name: membership.team.name,
        role: membership.role,
        isTeamAdmin: false,
      })),
  ];

  const assignees = await prisma.user.findMany({
    where: {
      memberships: {
        some: {
          teamId: {
            in: teams.map((team) => team.id),
          },
        },
      },
    },
    select: {
      id: true,
      username: true,
      avatarUrl: true,
      memberships: {
        where: {
          teamId: { in: teams.map((team) => team.id) },
        },
        select: {
          teamId: true,
        },
      },
    },
    orderBy: {
      username: "asc",
    },
  });

  return {
    tasks,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    filters: {
      teams,
      assignees,
    },
  };
}

export async function getTaskService(id: string, userId: string) {
  const task = await getAccessibleTask(id, userId);

  if (!task) {
    return {
      success: false as const,
      reason: "NOT_FOUND" as const,
    };
  }

  return {
    success: true as const,
    task,
  };
}

export async function updateTaskService(
  id: string,
  userId: string,
  data: UpdateTaskInput,
) {
  const existingTask = await getAccessibleTask(id, userId);

  if (!existingTask) {
    return {
      success: false as const,
      reason: "NOT_FOUND" as const,
    };
  }

  const canManage = await canManageTasks(userId, existingTask.teamId);
  const isAssignee = existingTask.assigneeId === userId;
  const onlyStatusUpdate =
    Object.keys(data).length === 1 && data.status !== undefined;

  if (!canManage && !(isAssignee && onlyStatusUpdate)) {
    return {
      success: false as const,
      reason: "NO_TASK_PERMISSION" as const,
    };
  }

  const targetAssigneeId =
    data.assigneeId === undefined ? existingTask.assigneeId : data.assigneeId;

  if (targetAssigneeId) {
    const assignee = await prisma.user.findUnique({
      where: { id: targetAssigneeId },
      select: { id: true },
    });

    if (!assignee) {
      return {
        success: false as const,
        reason: "ASSIGNEE_NOT_FOUND" as const,
      };
    }

    const assigneeIsMember = await isTeamMember(
      targetAssigneeId,
      existingTask.teamId,
    );

    if (!assigneeIsMember) {
      return {
        success: false as const,
        reason: "INVALID_ASSIGNEE" as const,
      };
    }
  }

  const { task, notifications } = await prisma.$transaction(async (tx) => {
    const task = await tx.task.update({
      where: { id },
      data: {
        title: data.title,
        description: data.description,
        status: data.status,
        deadline:
          data.deadline === undefined
            ? undefined
            : data.deadline === null
              ? null
              : new Date(data.deadline),
        assigneeId: data.assigneeId,
      },
    });

    const notifications: Notification[] = [];
    async function notify(
      recipientId: string,
      eventType: string,
      title: string,
      body: string,
    ) {
      if (recipientId === userId) return;
      notifications.push(
        await createNotificationService(
          {
            recipientId,
            actorId: userId,
            eventType,
            title,
            body,
            targetPath: "/app/tasks",
          },
          tx,
        ),
      );
    }

    const assignmentChanged = task.assigneeId !== existingTask.assigneeId;
    const detailsChanged =
      task.title !== existingTask.title ||
      task.description !== existingTask.description ||
      task.status !== existingTask.status ||
      (task.deadline?.getTime() ?? null) !==
        (existingTask.deadline?.getTime() ?? null);

    if (assignmentChanged) {
      if (existingTask.assigneeId) {
        await notify(
          existingTask.assigneeId,
          "TASK_UNASSIGNED",
          "Task assignment changed",
          `You are no longer assigned to "${task.title}".`,
        );
      }
      if (task.assigneeId) {
        await notify(
          task.assigneeId,
          "TASK_ASSIGNED",
          "New task assigned",
          `You were assigned "${task.title}".`,
        );
      }
    } else if (detailsChanged && task.assigneeId) {
      await notify(
        task.assigneeId,
        "TASK_UPDATED",
        "Task updated",
        `Your task "${task.title}" was updated.`,
      );
    }

    if (!task.assigneeId && (assignmentChanged || detailsChanged)) {
      notifications.push(
        ...(await notifyUnassignedTeam(
          tx,
          task,
          userId,
          "TASK_UPDATED",
          existingTask.assigneeId ? [existingTask.assigneeId] : [],
        )),
      );
    }

    return { task, notifications };
  });

  return {
    success: true as const,
    task,
    notifications,
  };
}

export async function deleteTaskService(id: string, userId: string) {
  const existingTask = await getAccessibleTask(id, userId);

  if (!existingTask) {
    return {
      success: false as const,
      reason: "NOT_FOUND" as const,
    };
  }

  const canManage = await canManageTasks(userId, existingTask.teamId);

  if (!canManage) {
    return {
      success: false as const,
      reason: "NO_TASK_PERMISSION" as const,
    };
  }

  const { task, notifications } = await prisma.$transaction(async (tx) => {
    const task = await tx.task.delete({ where: { id } });
    const notifications: Notification[] = [];

    if (task.assigneeId && task.assigneeId !== userId) {
      notifications.push(
        await createNotificationService(
          {
            recipientId: task.assigneeId,
            actorId: userId,
            eventType: "TASK_DELETED",
            title: "Task deleted",
            body: `Task "${task.title}" assigned to you was deleted.`,
            targetPath: "/app/tasks",
          },
          tx,
        ),
      );
    } else if (!task.assigneeId) {
      notifications.push(
        ...(await notifyUnassignedTeam(tx, task, userId, "TASK_DELETED")),
      );
    }

    return { task, notifications };
  });

  return {
    success: true as const,
    task,
    notifications,
  };
}

import { Prisma } from "../generated/prisma/client";
import {
  AdminAccessRequestStatus,
  GlobalRole,
} from "../generated/prisma/enums";
import {
  AdminAccessRequesterNotFoundError,
  AdminAccessRequestAlreadyPendingError,
  AdminAccessRequestNotFoundError,
  AdminAccessRequestNotAllowedError,
  AdminAccessRequestNotPendingError,
  AdminAccessRequestReasonRequiredError,
  AdminAccessRequesterNotEligibleError,
  AdminAccessRequestReviewDeniedError,
  AdminAccessRequestSelfReviewError,
} from "../errors/admin-access-request.errors";
import { prisma } from "../utils/prisma";
import { escapeLikePattern } from "../utils/escape-like-pattern";
import type {
  AdminAccessRequestListQuery,
  ApproveAdminAccessRequestInput,
  MyAdminAccessReviewQuery,
  RejectAdminAccessRequestInput,
} from "../validators/admin-access-request.validator";
import {
  canRequestAdminAccess,
  canReviewAdminAccessRequests,
} from "./global-permission.service";
import { createNotificationService } from "./notification.service";

export type CreateAdminAccessRequestInput = {
  reason: string;
};

const adminAccessRequestSelect = {
  id: true,
  requesterId: true,
  status: true,
  reason: true,
  reviewedById: true,
  reviewedAt: true,
  reviewNote: true,
  createdAt: true,
  updatedAt: true,
  requester: {
    select: {
      id: true,
      username: true,
      email: true,
      avatarUrl: true,
      globalRole: true,
    },
  },
  reviewedBy: {
    select: {
      id: true,
      username: true,
      avatarUrl: true,
    },
  },
} satisfies Prisma.AdminAccessRequestSelect;

async function getPendingRequestForReview(
  tx: Prisma.TransactionClient,
  requestId: string,
  reviewerId: string,
) {
  const reviewer = await tx.user.findUnique({
    where: { id: reviewerId },
    select: { globalRole: true },
  });

  if (!reviewer || !canReviewAdminAccessRequests(reviewer.globalRole)) {
    throw new AdminAccessRequestReviewDeniedError();
  }

  const request = await tx.adminAccessRequest.findUnique({
    where: { id: requestId },
    select: {
      requesterId: true,
      status: true,
    },
  });

  if (!request) {
    throw new AdminAccessRequestNotFoundError();
  }

  if (request.requesterId === reviewerId) {
    throw new AdminAccessRequestSelfReviewError();
  }

  if (request.status !== AdminAccessRequestStatus.PENDING) {
    throw new AdminAccessRequestNotPendingError();
  }

  return request;
}

export async function listAdminAccessRequestsService(
  query: AdminAccessRequestListQuery,
) {
  const search = query.search ? escapeLikePattern(query.search) : undefined;
  const where: Prisma.AdminAccessRequestWhereInput = {
    id: query.requestId,
    status: query.status,
    ...(search
      ? {
          OR: [
            {
              reason: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              requester: {
                username: {
                  contains: search,
                  mode: "insensitive" as const,
                },
              },
            },
            {
              requester: {
                email: {
                  contains: search,
                  mode: "insensitive" as const,
                },
              },
            },
          ],
        }
      : {}),
  };

  return listAdminAccessRequests(where, query);
}

export function listMyAdminAccessReviewsService(
  requesterId: string,
  query: MyAdminAccessReviewQuery,
) {
  return listAdminAccessRequests({
    requesterId,
    id: query.requestId,
    status: query.status ?? {
      in: [AdminAccessRequestStatus.APPROVED, AdminAccessRequestStatus.REJECTED],
    },
  }, query);
}

async function listAdminAccessRequests(
  where: Prisma.AdminAccessRequestWhereInput,
  { page, limit }: Pick<AdminAccessRequestListQuery, "page" | "limit">,
) {
  const [requests, total] = await prisma.$transaction([
    prisma.adminAccessRequest.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: adminAccessRequestSelect,
    }),
    prisma.adminAccessRequest.count({ where }),
  ]);

  return {
    requests,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function approveAdminAccessRequestService(
  requestId: string,
  reviewerId: string,
  data: ApproveAdminAccessRequestInput,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const request = await getPendingRequestForReview(
        tx,
        requestId,
        reviewerId,
      );

      const reviewedAt = new Date();
      await tx.adminAccessRequest.update({
        where: {
          id: requestId,
          status: AdminAccessRequestStatus.PENDING,
        },
        data: {
          status: AdminAccessRequestStatus.APPROVED,
          reviewedById: reviewerId,
          reviewedAt,
          reviewNote: data.reviewNote ?? null,
        },
      });

      const promoted = await tx.user.updateMany({
        where: {
          id: request.requesterId,
          globalRole: GlobalRole.USER,
        },
        data: {
          globalRole: GlobalRole.ADMIN,
        },
      });

      if (promoted.count !== 1) {
        throw new AdminAccessRequesterNotEligibleError();
      }

      const approvedRequest = await tx.adminAccessRequest.findUniqueOrThrow({
        where: { id: requestId },
        select: adminAccessRequestSelect,
      });
      const notification = await createNotificationService(
        {
          recipientId: request.requesterId,
          actorId: reviewerId,
          eventType: "ADMIN_ACCESS_APPROVED",
          title: "Admin access approved",
          body: "Your Admin access request was approved.",
          targetPath: `/app/profile/admin-access?requestId=${requestId}`,
        },
        tx,
      );
      const adminIds = await tx.user.findMany({
        where: { globalRole: GlobalRole.SUPER_ADMIN },
        select: { id: true },
      });
      return { ...approvedRequest, notification, adminIds };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new AdminAccessRequestNotPendingError();
    }

    throw error;
  }
}

export async function rejectAdminAccessRequestService(
  requestId: string,
  reviewerId: string,
  data: RejectAdminAccessRequestInput,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      await getPendingRequestForReview(tx, requestId, reviewerId);

      const rejectedRequest = await tx.adminAccessRequest.update({
        where: {
          id: requestId,
          status: AdminAccessRequestStatus.PENDING,
        },
        data: {
          status: AdminAccessRequestStatus.REJECTED,
          reviewedById: reviewerId,
          reviewedAt: new Date(),
          reviewNote: data.reviewNote ?? null,
        },
        select: adminAccessRequestSelect,
      });
      const notification = await createNotificationService(
        {
          recipientId: rejectedRequest.requesterId,
          actorId: reviewerId,
          eventType: "ADMIN_ACCESS_REJECTED",
          title: "Admin access request declined",
          body: "Your Admin access request was declined.",
          targetPath: `/app/profile/admin-access?requestId=${requestId}`,
        },
        tx,
      );
      const adminIds = await tx.user.findMany({
        where: { globalRole: GlobalRole.SUPER_ADMIN },
        select: { id: true },
      });
      return { ...rejectedRequest, notification, adminIds };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new AdminAccessRequestNotPendingError();
    }

    throw error;
  }
}

export async function getMyAdminAccessRequestService(requesterId: string) {
  return prisma.adminAccessRequest.findFirst({
    where: { requesterId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: adminAccessRequestSelect,
  });
}

export async function cancelMyAdminAccessRequestService(
  requesterId: string,
  requestId: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const request = await tx.adminAccessRequest.findUnique({
        where: { id: requestId, requesterId },
        select: { status: true },
      });

      if (!request) {
        throw new AdminAccessRequestNotFoundError();
      }

      if (request.status !== AdminAccessRequestStatus.PENDING) {
        throw new AdminAccessRequestNotPendingError();
      }

      const canceledRequest = await tx.adminAccessRequest.update({
        where: {
          id: requestId,
          requesterId,
          status: AdminAccessRequestStatus.PENDING,
        },
        data: {
          status: AdminAccessRequestStatus.CANCELLED,
        },
        select: adminAccessRequestSelect,
      });
      const adminIds = await tx.user.findMany({
        where: { globalRole: GlobalRole.SUPER_ADMIN },
        select: { id: true },
      });
      return { ...canceledRequest, adminIds };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new AdminAccessRequestNotPendingError();
    }

    throw error;
  }
}

export async function createAdminAccessRequestService(
  requesterId: string,
  data: CreateAdminAccessRequestInput,
) {
  const reason = data.reason.trim();
  if (!reason) {
    throw new AdminAccessRequestReasonRequiredError();
  }

  const requester = await prisma.user.findUnique({
    where: { id: requesterId },
    select: { globalRole: true },
  });

  if (!requester) {
    throw new AdminAccessRequesterNotFoundError();
  }

  if (!canRequestAdminAccess(requester.globalRole)) {
    throw new AdminAccessRequestNotAllowedError();
  }

  const pendingRequest = await prisma.adminAccessRequest.findFirst({
    where: {
      requesterId,
      status: AdminAccessRequestStatus.PENDING,
    },
    select: { id: true },
  });

  if (pendingRequest) {
    throw new AdminAccessRequestAlreadyPendingError();
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const request = await tx.adminAccessRequest.create({
        data: { requesterId, reason },
        select: adminAccessRequestSelect,
      });
      const adminIds = await tx.user.findMany({
        where: { globalRole: GlobalRole.SUPER_ADMIN },
        select: { id: true },
      });
      return { ...request, adminIds };
    });
  } catch (error) {
    // The partial unique index is the concurrency-safe backstop when two
    // requests for the same user arrive before either pre-check completes.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AdminAccessRequestAlreadyPendingError();
    }

    throw error;
  }
}

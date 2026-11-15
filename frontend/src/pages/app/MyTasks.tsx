import { Plus, Search } from "lucide-react";
import Divider from "../../components/Divider";
import FilterSelect from "../../components/FilterSelect";
import { useState } from "react";
import TaskTable from "../../components/tasks/TaskTable";
import { mockMemberships, mockUser } from "../../utils/mockAuth";
import type { TaskStatus } from "../../types/task";
import { mockTasks } from "../../utils/mockTasks";

export default function MyTasks() {
  const [team, setTeam] = useState("");
  const [assignee, setAssignee] = useState("");
  const [status, setStatus] = useState("");
  const [deadline, setDeadline] = useState("");
  const [sort, setSort] = useState("deadline");

  const [tasks, setTasks] = useState(mockTasks);

  function updateStatus(taskId: string, status: TaskStatus) {
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, status } : task)),
    );
  }

  function clearFilters() {
    setTeam("");
    setAssignee("");
    setStatus("");
    setDeadline("");
    setSort("deadline");
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <p className="font-mono text-xs tracking-widest text-gray-500">
        ACROSS YOUR TEAMS
      </p>

      <h1 className="mt-2 text-2xl font-bold text-[#19192f]">My tasks</h1>

      <div className="flex justify-between items-center">
        <p className="mt-2 text-xs text-gray-600">
          Everything assigned to you, from every team you belong to.
        </p>
        <button className="bg-orange-500 text-gray-900 hover:bg-orange-700 flex items-center justify-center gap-2 px-3 py-2 rounded-md font-bold text-sm">
          <Plus size={15} />
          <span>Create task</span>
        </button>
      </div>

      <Divider className="my-4" />

      <div className="bg-white border border-gray-200 rounded-md p-3 flex flex-col gap-4 mb-5">
        <div className="relative">
          <input
            className="w-full text-sm border border-gray-300 rounded-md p-2 pl-8 outline-none transition-colors focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            placeholder="Search by title, description, person, or ID"
            type="search"
          />
          <Search
            className="text-gray-500 absolute top-1/2 -translate-y-1/2 left-2.5 active:border-orange-500"
            size={15}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FilterSelect
            value={team}
            onChange={setTeam}
            options={[
              { label: "All teams", value: "" },
              { label: "Launch crew", value: "launch-crew" },
              { label: "Ops desk", value: "ops-desk" },
            ]}
          />

          <FilterSelect
            value={assignee}
            onChange={setAssignee}
            options={[
              { label: "All assignees", value: "" },
              { label: "Assigned to me", value: "me" },
              { label: "Unassigned", value: "unassigned" },
            ]}
          />

          <FilterSelect
            value={status}
            onChange={setStatus}
            options={[
              { label: "Any status", value: "" },
              { label: "To do", value: "TODO" },
              { label: "In progress", value: "IN_PROGRESS" },
              { label: "Done", value: "DONE" },
            ]}
          />

          <FilterSelect
            value={deadline}
            onChange={setDeadline}
            options={[
              { label: "Any deadline", value: "" },
              { label: "Overdue", value: "overdue" },
              { label: "Due this week", value: "week" },
            ]}
          />

          <FilterSelect
            value={sort}
            onChange={setSort}
            options={[
              { label: "Sort: soonest deadline", value: "deadline" },
              { label: "Sort: recently updated", value: "updatedAt" },
              { label: "Sort: title A-Z", value: "title" },
            ]}
          />
        </div>

        <div className="flex justify-between">
          <div className="text-sm text-gray-600">
            <span>13</span> of <span>13</span> tasks
          </div>

          <button
            className="text-orange-700 text-sm font-semibold hover:underline cursor-pointer"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      </div>

      <TaskTable
        tasks={tasks}
        currentUserId={mockUser.id}
        memberships={mockMemberships}
        onStatusChange={updateStatus}
      />
    </div>
  );
}

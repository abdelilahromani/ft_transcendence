import { useRef, useState, type ReactNode } from "react";
import { AppShell } from "../components/layout";
import {
  ActivityItem,
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  ColorPicker,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FormField,
  GlobalRoleBadge,
  IconButton,
  Input,
  Modal,
  Pagination,
  PermissionMatrix,
  RoleBadge,
  SectionLabel,
  Select,
  Spinner,
  StatusDot,
  TeamMark,
  Textarea,
  ToastViewport,
  teamPermissionRoles,
  teamPermissionRows,
  type DataTableColumn,
  type GlobalRole,
  type PresenceStatus,
  type ToastMessage,
} from "../components/ui";

const previewUser = {
  username: "aromani",
  email: "aromani@student.1337.ma",
  avatarUrl: null,
  globalRole: "ADMIN" as const,
};

const previewTeams = [
  { id: "teamroom", name: "TeamRoom", colour: "#2563eb" },
  { id: "design", name: "Design crew", colour: "#ff6836" },
];

const colourTokens = [
  { name: "Shell", value: "#11182b", token: "--tr-color-navy-900" },
  { name: "Brand", value: "#2563eb", token: "--tr-color-blue-600" },
  { name: "Accent", value: "#ff6836", token: "--tr-color-orange-500" },
  { name: "Page", value: "#f6f8fb", token: "--tr-color-page" },
  { name: "Surface", value: "#ffffff", token: "--tr-color-surface" },
  { name: "Ink", value: "#151b2c", token: "--tr-color-text" },
];

type SampleUser = {
  id: string;
  name: string;
  email: string;
  role: GlobalRole;
  status: PresenceStatus;
};

const sampleUsers: SampleUser[] = [
  {
    id: "1",
    name: "Sara Benali",
    email: "sara@teamroom.dev",
    role: "ADMIN",
    status: "online",
  },
  {
    id: "2",
    name: "Youssef Amrani",
    email: "youssef@teamroom.dev",
    role: "MODERATOR",
    status: "away",
  },
  {
    id: "3",
    name: "Lina Idrissi",
    email: "lina@teamroom.dev",
    role: "USER",
    status: "offline",
  },
];

const sampleUserColumns: DataTableColumn<SampleUser>[] = [
  {
    key: "user",
    header: "User",
    isRowHeader: true,
    render: (user) => (
      <div className="flex items-center gap-3">
        <Avatar name={user.name} status={user.status} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block truncate text-xs font-normal text-muted">
            {user.email}
          </span>
        </span>
      </div>
    ),
  },
  {
    key: "role",
    header: "Global role",
    render: (user) => <GlobalRoleBadge role={user.role} />,
  },
  {
    key: "status",
    header: "Status",
    render: (user) => <StatusDot status={user.status} showLabel />,
  },
  {
    key: "actions",
    header: "Actions",
    mobileLabel: "Actions",
    align: "right",
    render: (user) => (
      <IconButton aria-label={`Open actions for ${user.name}`} size="sm">
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <circle cx="4" cy="10" r="1.4" />
          <circle cx="10" cy="10" r="1.4" />
          <circle cx="16" cy="10" r="1.4" />
        </svg>
      </IconButton>
    ),
  },
];

type ShowcaseSectionProps = {
  number: string;
  title: string;
  description: string;
  children: ReactNode;
};

function ShowcaseSection({
  number,
  title,
  description,
  children,
}: ShowcaseSectionProps) {
  return (
    <section className="scroll-mt-6 border-t border-border pt-8">
      <div className="mb-6 max-w-2xl">
        <SectionLabel>{number}</SectionLabel>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}

export default function DesignSystem() {
  const [teamColour, setTeamColour] = useState("#2563eb");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastId = useRef(0);

  function addToast(
    title: string,
    description?: string,
    tone: ToastMessage["tone"] = "success",
  ) {
    toastId.current += 1;
    setToasts((current) => [
      ...current,
      { id: String(toastId.current), title, description, tone },
    ]);
  }

  function createPreviewTeam() {
    setModalOpen(false);
    addToast("Team created", "The new team is ready for members.");
  }

  return (
    <AppShell user={previewUser} teams={previewTeams}>
      <div className="space-y-12 pb-12">
        <header className="teamroom-grid relative overflow-hidden rounded-xl bg-shell px-6 py-10 text-white shadow-card sm:px-10 sm:py-12">
          <div className="absolute inset-y-0 right-0 w-1/3 bg-[radial-gradient(circle_at_center,rgba(255,104,54,0.22),transparent_70%)]" />
          <div className="relative max-w-3xl">
            <div className="flex items-center gap-3">
              <TeamMark onDark size="lg" />
              <SectionLabel className="text-sky-300">TeamRoom interface guide</SectionLabel>
            </div>
            <h1 className="mt-6 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
              One visual language for every team interaction.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
              Reusable React and TypeScript components based on the TeamRoom Figma design.
            </p>
          </div>
        </header>

        <ShowcaseSection
          number="01 / Foundations"
          title="Colour and type"
          description="The navy shell carries navigation, blue handles interaction, and orange marks important TeamRoom moments."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {colourTokens.map((colour) => (
              <Card key={colour.name} padding="sm">
                <div
                  className="h-20 rounded-md border border-black/5"
                  style={{ backgroundColor: colour.value }}
                />
                <div className="mt-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{colour.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-muted">{colour.value}</p>
                  </div>
                  <code className="text-right font-mono text-[10px] text-muted">
                    {colour.token}
                  </code>
                </div>
              </Card>
            ))}
          </div>

          <Card className="mt-4 grid gap-6 md:grid-cols-2" padding="lg">
            <div>
              <SectionLabel>Display / Inter</SectionLabel>
              <p className="mt-3 text-3xl font-bold tracking-tight">Teams move together.</p>
              <p className="mt-2 text-sm leading-6 text-muted">
                Clear hierarchy keeps collaborative work easy to scan.
              </p>
            </div>
            <div>
              <SectionLabel>Utility / Mono</SectionLabel>
              <p className="mt-3 font-mono text-sm">OWNER · 12 MEMBERS · ONLINE</p>
              <p className="mt-3 font-mono text-xs leading-6 text-muted">
                POST /api/teams/:teamId/members
              </p>
            </div>
          </Card>
        </ShowcaseSection>

        <ShowcaseSection
          number="02 / Actions"
          title="Buttons"
          description="Actions keep a consistent height, clear priority, and visible loading or disabled feedback."
        >
          <Card className="space-y-6" padding="lg">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Primary action</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Delete team</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
              <Button loading loadingText="Saving">Save changes</Button>
              <Button disabled>Disabled</Button>
              <IconButton aria-label="Add item" variant="secondary">
                <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </IconButton>
            </div>
          </Card>
        </ShowcaseSection>

        <ShowcaseSection
          number="03 / Forms"
          title="Inputs and team settings"
          description="The same field rhythm is used in create-team, member management, and admin forms."
        >
          <Card className="grid gap-6 md:grid-cols-2" padding="lg">
            <FormField
              label="Team name"
              htmlFor="preview-team-name"
              helperText="Use a short name your teammates will recognise."
              required
            >
              <Input
                id="preview-team-name"
                placeholder="Design crew"
                aria-describedby="preview-team-name-help"
              />
            </FormField>

            <FormField label="Your role" htmlFor="preview-role">
              <Select id="preview-role" defaultValue="manager">
                <option value="owner">Owner</option>
                <option value="manager">Manager</option>
                <option value="member">Member</option>
              </Select>
            </FormField>

            <FormField label="Description" htmlFor="preview-description">
              <Textarea
                id="preview-description"
                placeholder="What is this team working on?"
              />
            </FormField>

            <FormField
              label="Validation example"
              htmlFor="preview-error"
              error="Team name is required."
            >
              <Input
                id="preview-error"
                error
                aria-describedby="preview-error-error"
              />
            </FormField>

            <div>
              <p className="mb-3 text-sm font-semibold">Team colour</p>
              <ColorPicker
                name="preview-team-colour"
                value={teamColour}
                onChange={setTeamColour}
              />
            </div>

            <Checkbox
              label="Team notifications"
              description="Receive updates when members join or roles change."
              checked={notificationsEnabled}
              onChange={(event) => setNotificationsEnabled(event.target.checked)}
            />
          </Card>
        </ShowcaseSection>

        <ShowcaseSection
          number="04 / Identity"
          title="People, roles, and status"
          description="Compact identity components make member and admin lists readable without losing context."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <Card padding="lg">
              <SectionLabel>Avatars and presence</SectionLabel>
              <div className="mt-5 flex flex-wrap items-end gap-5">
                <Avatar name="Sara Benali" size="xl" status="online" />
                <Avatar name="Youssef Amrani" size="lg" status="away" />
                <Avatar name="Lina Idrissi" size="md" status="busy" />
                <StatusDot status="offline" showLabel />
              </div>
            </Card>

            <Card padding="lg">
              <SectionLabel>Roles and states</SectionLabel>
              <div className="mt-5 flex flex-wrap gap-2">
                <RoleBadge role="OWNER" />
                <RoleBadge role="MANAGER" />
                <RoleBadge role="MEMBER" />
                <GlobalRoleBadge role="ADMIN" />
                <GlobalRoleBadge role="MODERATOR" />
                <GlobalRoleBadge role="GUEST" />
                <Badge tone="success">Active</Badge>
                <Badge tone="warning">Pending</Badge>
              </div>
            </Card>
          </div>
        </ShowcaseSection>

        <ShowcaseSection
          number="05 / Feedback"
          title="Messages, loading, and dialogs"
          description="Feedback explains what happened and keeps destructive actions deliberate."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <Alert tone="info" title="Member permissions">
                Managers can add members, but only owners can change roles.
              </Alert>
              <Alert tone="success" title="Changes saved">
                Team details are up to date.
              </Alert>
              <Alert tone="warning" title="Ownership required">
                Transfer ownership before leaving this team.
              </Alert>
              <Alert tone="danger" title="Invite failed">
                Check the username and try again.
              </Alert>
            </div>

            <Card className="flex flex-col justify-between" padding="lg">
              <div>
                <SectionLabel>Interactive feedback</SectionLabel>
                <div className="mt-5 flex items-center gap-4">
                  <Spinner />
                  <Spinner showLabel label="Loading members" />
                </div>
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button onClick={() => setModalOpen(true)}>Open modal</Button>
                <Button variant="danger" onClick={() => setConfirmOpen(true)}>
                  Confirm delete
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => addToast("Invite sent", "Sara will receive the invitation.")}
                >
                  Show toast
                </Button>
              </div>
            </Card>
          </div>
        </ShowcaseSection>

        <ShowcaseSection
          number="06 / Data"
          title="Users table and pagination"
          description="Tables stay dense on desktop and become labelled cards on smaller screens."
        >
          <DataTable
            caption="TeamRoom user examples"
            columns={sampleUserColumns}
            rows={sampleUsers}
            getRowKey={(user) => user.id}
          />
          <div className="mt-4">
            <Pagination
              page={page}
              totalPages={5}
              totalItems={42}
              pageSize={10}
              itemLabel="users"
              onPageChange={setPage}
            />
          </div>
        </ShowcaseSection>

        <ShowcaseSection
          number="07 / Permissions"
          title="Team role matrix"
          description="Permission labels reflect the backend rules, including the manager's limited member-removal access."
        >
          <PermissionMatrix
            caption="Team permissions by role"
            roles={teamPermissionRoles}
            permissions={teamPermissionRows}
          />
        </ShowcaseSection>

        <ShowcaseSection
          number="08 / Content states"
          title="Activity and empty spaces"
          description="Empty and activity states help users understand what to do next."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <Card padding="lg">
              <SectionLabel>Recent activity</SectionLabel>
              <div className="mt-3 divide-y divide-border">
                <ActivityItem
                  title="Sara joined Design crew"
                  description="Added by Youssef Amrani"
                  time="2m ago"
                />
                <ActivityItem
                  title="Role changed to Manager"
                  description="Lina can now add and remove members."
                  time="1h ago"
                />
              </div>
            </Card>

            <Card padding="none">
              <EmptyState
                title="No pending invitations"
                description="Invite a teammate when you are ready to start collaborating."
                action={<Button size="sm">Invite teammate</Button>}
              />
            </Card>
          </div>
        </ShowcaseSection>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create a team"
        description="Set the basics now. You can update them later."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createPreviewTeam}>Create team</Button>
          </>
        }
      >
        <div className="space-y-5">
          <FormField label="Team name" htmlFor="modal-team-name" required>
            <Input id="modal-team-name" placeholder="Design crew" />
          </FormField>
          <FormField label="Description" htmlFor="modal-team-description">
            <Textarea id="modal-team-description" placeholder="What will this team work on?" />
          </FormField>
          <FormField label="Team colour" htmlFor="modal-team-colour">
            <div id="modal-team-colour">
              <ColorPicker
                name="modal-colour"
                value={teamColour}
                onChange={setTeamColour}
              />
            </div>
          </FormField>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          addToast("Team deleted", "The team and its memberships were removed.", "danger");
        }}
        title="Delete this team?"
        description="This removes the team for every member. This action cannot be undone."
        confirmLabel="Delete team"
        tone="danger"
      />

      <ToastViewport
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((current) => current.filter((toast) => toast.id !== id))
        }
      />
    </AppShell>
  );
}

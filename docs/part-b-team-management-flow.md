# TeamRoom Part B: how “Edit a team” works

![TeamRoom Part B edit-team flow](./part-b-team-management-flow.svg)

This note and its SVG describe the implementation currently in this repository. They are not a proposed architecture. The main scenario is **Edit a team** because it connects route state, local form state, TanStack Query, the Express API, Prisma, PostgreSQL, and the displayed UI in one real flow.

## One-sentence definition

React local state is short-lived browser memory owned by a mounted component; TanStack Query’s cache is separate browser memory for server data that was fetched from the API.

## The story (about 190 words)

When the browser opens `/app/teams/:teamId`, React Router renders `TeamOverview`, and `useParams` supplies the `teamId`. `useTeam(teamId)` looks under `["teams", "detail", teamId]`; when that entry needs fetching, `getTeam` sends `GET /api/teams/:teamId`, and the returned team is cached and displayed. The controlling team Admin can click **Edit team** because the response grants `permissions.canEditTeam`. The parent resets old mutation status, opens `TeamFormModal`, and passes the current values, callbacks, pending state, and error. Typing changes only the modal’s local `name` and `description`—nothing is saved yet. On Save, the modal validates and trims the draft, then awaits the parent, which awaits `updateTeam.mutateAsync`. The helper sends `PATCH /api/teams/:teamId`; Express validates the request, checks that the caller is the team’s controlling `ADMIN` or `SUPER_ADMIN`, and Prisma updates PostgreSQL. The 200 response is mutation data, not query data. `onSuccess` invalidates the detail and team collection keys. Active matching queries normally refetch, while the mutation resolves after the returned invalidation promises finish. The modal then closes; arriving responses replace cached data, and subscribed components re-render. On failure, the modal stays open and shows the request error.

## Installed versions checked

The installed dependency tree (`npm ls --depth=0`) was checked, rather than inferring behavior from framework names alone.

| Library | Installed version | Why it matters here |
|---|---:|---|
| React / React DOM | 19.3.0 | `createRoot`, components, state and effects |
| React Router DOM | 7.18.5 | nested routes, params, search params, location, navigation |
| TanStack React Query | 5.105.0 | queries, mutations, cache invalidation and mutation state |
| Vite | 8.3.5 | builds/serves the client bundle; it does not itself prove CSR |
| Express | 5.2.1 | REST routing and middleware |
| Prisma Client | 7.10.0 | verified database reads/writes |

The package declarations are in [`frontend/package.json`](../frontend/package.json#L12-L21) and [`backend/package.json`](../backend/package.json#L15-L32). CSR is verified from `createRoot`; no server render or hydration entry point is present in the inspected frontend ([`frontend/src/main.tsx`](../frontend/src/main.tsx#L18-L25)).

## Concepts that are actually used

| Concept | Plain meaning | Exact TeamRoom use | Evidence |
|---|---|---|---|
| `useState` | Local state owned by one component | `TeamOverview` stores modal visibility; `TeamFormModal` stores the name, description, and local validation message. | [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L22-L35), [`TeamFormModal.tsx`](../frontend/src/components/teams/TeamFormModal.tsx#L31-L33) |
| `useEffect` + cleanup | Synchronizes a component with something outside React, then undoes that work | The modal adds a `window` Escape-key listener and removes it during cleanup. | [`TeamFormModal.tsx`](../frontend/src/components/teams/TeamFormModal.tsx#L35-L44) |
| Parent/child props | A parent gives a child values and callbacks | `TeamOverview` gives `TeamFormModal` initial values, mutation status/error, `onClose`, and `onSubmit`. This is one direct hop, not props drilling. | [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L180-L193), [`TeamFormModal.tsx`](../frontend/src/components/teams/TeamFormModal.tsx#L10-L29) |
| `useParams` | Reads dynamic path segments | Gets `teamId` from `/app/teams/:teamId`. | [`App.tsx`](../frontend/src/App.tsx#L20-L25), [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L22-L25) |
| `useSearchParams` | Reads/writes the URL query string | Elsewhere in Part B, `?create=true` controls the create-team modal. | [`Teams.tsx`](../frontend/src/pages/app/Teams.tsx#L12-L35) |
| `useLocation` | Reads the current browser location | The sidebar parses `location.pathname` to decide which team is expanded. | [`TeamsSection.tsx`](../frontend/src/components/layout/TeamsSection.tsx#L13-L23) |
| `useNavigate` | Changes the route from code | Create navigates to the new team; leave/delete navigate back to `/app/teams`. | [`Teams.tsx`](../frontend/src/pages/app/Teams.tsx#L37-L45), [`TeamManagement.tsx`](../frontend/src/components/teams/TeamManagement.tsx#L74-L92) |
| `QueryClient` / provider | Owns and shares the query cache | One client wraps the router; query defaults are `retry: 1` and `staleTime: 30_000`. Those defaults are under `queries`, not mutations. | [`main.tsx`](../frontend/src/main.tsx#L9-L24) |
| `useQuery` | Subscribes a component to cached server data and a fetch function | `useTeam` uses the detail key, `getTeam` query function, and `enabled: Boolean(teamId)`. The page reads `data`, `isPending`, `isError`, `error`, and `refetch`. | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L42-L47), [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L23-L24) |
| `queryKey` / `queryFn` / `enabled` | Cache address, fetch work, and permission to auto-run | The main key is `["teams","detail",teamId]`; `getTeam(teamId)` fetches it only when `teamId` is truthy. | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L27-L47) |
| `useMutation` / `mutationFn` | Tracks a server write and the function that performs it | `useUpdateTeam` calls `updateTeam(teamId, data)`. | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L69-L78) |
| `useQueryClient` | Gives a hook access to the shared cache manager | `useUpdateTeam` obtains it to invalidate the detail and list keys. | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L69-L76) |
| `mutateAsync` / variables | Starts a mutation and returns a Promise; its input becomes mutation variables | The parent awaits `{ name, description }`. Elsewhere, the members page reads `updateRole.variables?.userId` to show row-specific pending UI. | [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L38-L44), [`Members.tsx`](../frontend/src/pages/app/team/Members.tsx#L172-L186) |
| `isPending` / `error` | Reactive mutation status | Saving changes the button to “Saving…”, disables controls, and displays the mutation error in the modal. | [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L181-L193), [`TeamFormModal.tsx`](../frontend/src/components/teams/TeamFormModal.tsx#L143-L164) |
| `onSuccess` | Runs after the mutation request succeeds | Returns `Promise.all` for the exact detail and My Teams list keys, so the mutation stays pending while active matching refetches finish. | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts) |
| `invalidateQueries` | Marks matching cached data stale; active enabled matches are normally refetched | Update invalidates the exact detail and My Teams list keys. The detail and sidebar list are active on the overview. | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts), [`AppSidebar.tsx`](../frontend/src/components/layout/AppSidebar.tsx) |
| `refetch` | Manually requests a query again | The overview’s “Try again” button calls the detail query’s `refetch`. | [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L50-L74) |
| `reset` | Clears mutation status/data/error; it does not undo a backend write | Opening and closing Edit calls `updateTeam.reset()`. | [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L28-L35) |
| `removeQueries` | Deletes matching entries from the browser query cache | Used for successful delete and leave flows, not the edit flow. | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L81-L90), [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L123-L131) |
| CSR | React renders the app in the browser | `createRoot(...).render(...)` mounts the app; no SSR/hydration code was found. | [`main.tsx`](../frontend/src/main.tsx#L18-L25) |

## Evidence map

| Diagram box | Actual code | Source |
|---|---|---|
| URL state | nested `:teamId` route + `useParams` | [`App.tsx`](../frontend/src/App.tsx#L20-L25), [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L22-L24) |
| `TeamOverview` load states | `useTeam`, loading/error/Retry branches | [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L22-L78) |
| Detail cache | `teamKeys.detail`, `useTeam` | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L27-L47) |
| Initial `GET` helper | `getTeam` → `apiRequest` | [`teamApi.ts`](../frontend/src/utils/teamApi.ts#L33-L61) |
| Edit button / modal visibility | `openEditModal`, `isEditOpen` | [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L26-L35), [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L110-L119) |
| Form draft and Escape effect | `TeamFormModal` local state and effect | [`TeamFormModal.tsx`](../frontend/src/components/teams/TeamFormModal.tsx#L31-L61) |
| Awaited save chain | `handleSubmit` → prop → `handleUpdateTeam` → `mutateAsync` | [`TeamFormModal.tsx`](../frontend/src/components/teams/TeamFormModal.tsx#L46-L61), [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L38-L44) |
| PATCH helper | `updateTeam` | [`teamApi.ts`](../frontend/src/utils/teamApi.ts#L78-L83) |
| Express route | `/api` + `/teams` + `PATCH /:teamId` | [`app.ts`](../backend/src/app.ts#L27), [`routes/index.ts`](../backend/src/routes/index.ts#L19), [`team.routes.ts`](../backend/src/routes/team.routes.ts#L27-L39) |
| Validation/controller | `updateTeam` controller + `updateTeamValidator` | [`team.controller.ts`](../backend/src/controllers/team.controller.ts#L500-L550), [`team.validator.ts`](../backend/src/validators/team.validator.ts#L24-L32) |
| Controlling-admin check + database update | `updateTeamService` | [`team.service.ts`](../backend/src/services/team.service.ts) |
| Database model | Prisma `Team` and `TeamMember` models | [`schema.prisma`](../backend/prisma/schema.prisma#L90-L128) |
| 200 TeamRecord | controller response + selected service fields | [`team.controller.ts`](../backend/src/controllers/team.controller.ts#L529-L535), [`team.service.ts`](../backend/src/services/team.service.ts#L601-L612) |
| Cache invalidation | `useUpdateTeam.onSuccess` | [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L69-L78) |
| Detail GET response shape | `getTeamService` selection and result | [`team.service.ts`](../backend/src/services/team.service.ts#L615-L656) |
| Failure display | `ApiError`, mutation error prop, modal catch | [`teamApi.ts`](../frontend/src/utils/teamApi.ts#L21-L52), [`Overview.tsx`](../frontend/src/pages/app/team/Overview.tsx#L189-L192), [`TeamFormModal.tsx`](../frontend/src/components/teams/TeamFormModal.tsx#L56-L60) |

## Small side flows elsewhere in Part B

- Create: `?create=true` opens the same form modal; `POST /api/teams` succeeds, the list is invalidated, the modal closes, and `useNavigate` opens the new team ([`Teams.tsx`](../frontend/src/pages/app/Teams.tsx#L16-L45)).
- Members: role updates and removals invalidate the team detail, member list, and collection queries. Only the controlling admin can assign roles; a manager can remove a normal member but cannot remove another manager or the controlling admin ([`Members.tsx`](../frontend/src/pages/app/team/Members.tsx), [`useTeams.ts`](../frontend/src/hooks/useTeams.ts)).
- Invitations: the controlling admin and managers can invite platform users and manage invitation requests. Acceptance creates the `MEMBER` row; sending an invitation alone does not grant team access ([`TeamInvitationDashboard.tsx`](../frontend/src/components/teams/TeamInvitationDashboard.tsx), [`useTeamInvitations.ts`](../frontend/src/hooks/useTeamInvitations.ts)).
- Leave/delete: the successful mutation removes the detail cache entry, invalidates the list, and the component navigates back to `/app/teams` ([`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L81-L90), [`useTeams.ts`](../frontend/src/hooks/useTeams.ts#L123-L131), [`TeamManagement.tsx`](../frontend/src/components/teams/TeamManagement.tsx#L83-L92)).

## Mentioned concepts omitted from the main diagram

- `useRef`: not found in the Part B frontend. The name input uses the HTML `autoFocus` prop instead.
- Custom React Context: not found for this feature. `QueryClientProvider` is a library provider, but the app does not define a Part B context.
- Props drilling: not verified. The edit flow passes props directly from `TeamOverview` to `TeamFormModal`; no intermediate component merely forwards them.
- `setQueryData`: not used. The PATCH response is not written directly into the query cache.
- Optimistic updates / `onMutate`: not found. The edit flow waits for the server and then invalidates queries.
- A Socket.IO team-edit event: not found in the update controller; the edit UI synchronizes through query refetches.
- SSR and hydration: not found; the inspected entry point uses client-side `createRoot`.
- Mutation retry settings: not configured. The visible `retry: 1` setting is inside `defaultOptions.queries`.

## Timing detail worth remembering

In TanStack Query 5.105.0, `invalidateQueries` returns a Promise that covers matching active-query refetches. This implementation returns a `Promise.all` from `onSuccess`, so `mutateAsync` stays pending until those invalidation promises settle. `closeEditModal()` therefore runs after that awaited mutation chain.

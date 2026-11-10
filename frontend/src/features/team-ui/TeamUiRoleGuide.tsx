const teamRolePermissions = [
  {
    permission: "View team and members",
    owner: "Allowed",
    manager: "Allowed",
    member: "Allowed",
  },
  {
    permission: "Add members",
    owner: "Allowed",
    manager: "Allowed",
    member: "Not allowed",
  },
  {
    permission: "Change member roles",
    owner: "Allowed",
    manager: "Not allowed",
    member: "Not allowed",
  },
  {
    permission: "Remove members",
    owner: "Non-owners",
    manager: "Members only",
    member: "Not allowed",
  },
  {
    permission: "Edit team details",
    owner: "Allowed",
    manager: "Not allowed",
    member: "Not allowed",
  },
  {
    permission: "Transfer or delete team",
    owner: "Allowed",
    manager: "Not allowed",
    member: "Not allowed",
  },
];

export default function TeamUiRoleGuide() {
  return (
    <section className="mt-10 border border-slate-200 bg-white">
      <header className="border-b border-slate-200 px-6 py-5">
        <p className="font-mono text-xs tracking-[0.16em] text-orange-700 uppercase">
          Team permissions
        </p>
        <h2 className="mt-2 text-xl font-bold text-slate-950">
          What each team role can do
        </h2>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full min-w-2xl border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 font-mono text-xs text-slate-500 uppercase">
              <th className="px-6 py-4 font-medium" scope="col">
                Team permission
              </th>
              <th className="px-5 py-4 font-medium" scope="col">
                Owner
              </th>
              <th className="px-5 py-4 font-medium" scope="col">
                Manager
              </th>
              <th className="px-5 py-4 font-medium" scope="col">
                Member
              </th>
            </tr>
          </thead>
          <tbody>
            {teamRolePermissions.map((row) => (
              <tr
                className="border-b border-slate-200 last:border-b-0"
                key={row.permission}
              >
                <th
                  className="px-6 py-4 font-semibold text-slate-950"
                  scope="row"
                >
                  {row.permission}
                </th>
                <TeamUiPermissionCell value={row.owner} />
                <TeamUiPermissionCell value={row.manager} />
                <TeamUiPermissionCell value={row.member} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TeamUiPermissionCell({ value }: { value: string }) {
  const isDenied = value === "Not allowed";

  return (
    <td
      className={`px-5 py-4 font-mono text-xs ${isDenied ? "text-slate-400" : "text-teal-800"}`}
    >
      {value}
    </td>
  );
}

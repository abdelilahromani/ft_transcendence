type Props = {
  method: string;
  path: string;
  description: string;
  inputs?: string[];
};

export default function EndpointCard({
  method,
  path,
  description,
  inputs = [],
}: Props) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded bg-orange-100 px-2 py-1 font-mono text-xs font-bold text-orange-600">
          {method}
        </span>
        <code className="text-sm font-semibold">{path}</code>
      </div>

      <p className="mt-3 text-sm text-gray-600">{description}</p>

      {inputs.length > 0 && (
        <div className="mt-4 text-sm text-gray-600">
          <p className="mb-2 font-semibold text-gray-900">Inputs</p>
          {inputs.map((input) => (
            <p key={input} className="py-1 font-mono text-xs">
              {input}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

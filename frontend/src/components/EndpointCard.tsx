import { useState } from "react";
import { ChevronDown } from "lucide-react";

type Props = {
  method: string;
  path: string;
  description: string;
  inputs?: string[];
  curl: string;
  response: string;
};

export default function EndpointCard({
  method,
  path,
  description,
  inputs = [],
  curl,
  response,
}: Props) {
  const [open, setOpen] = useState(false);

  const colors: Record<string, string> = {
    GET: "bg-blue-100 text-blue-700",
    POST: "bg-green-100 text-green-700",
    PUT: "bg-yellow-100 text-yellow-700",
    DELETE: "bg-red-100 text-red-700",
  };

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full cursor-pointer items-center gap-4 p-4 text-left hover:bg-gray-50"
      >
        <span
          className={`w-16 shrink-0 rounded px-2 py-1 text-center font-mono text-xs font-bold ${
            colors[method] ?? "bg-gray-100 text-gray-700"
          }`}
        >
          {method}
        </span>

        <div className="min-w-0 flex-1">
          <p className="break-all font-mono text-sm font-semibold">{path}</p>
          <p className="mt-1 text-xs text-gray-500">{description}</p>
        </div>

        <ChevronDown
          size={18}
          className={`shrink-0 text-gray-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="space-y-4 border-t border-gray-200 p-4">
          {inputs.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold text-gray-500">
                PARAMETERS
              </p>

              <div className="flex flex-wrap gap-2">
                {inputs.map((input) => (
                  <code
                    key={input}
                    className="rounded bg-gray-100 px-2 py-1 text-xs"
                  >
                    {input}
                  </code>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold text-gray-500">
              CURL EXAMPLE
            </p>

            <pre className="overflow-x-auto rounded-md bg-[#19192f] p-4 text-xs leading-6 text-white">
              <code>{curl}</code>
            </pre>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-gray-500">
              EXAMPLE RESPONSE
            </p>

            <pre className="overflow-x-auto rounded-md bg-[#19192f] p-4 text-xs leading-6 text-white">
              <code>{response}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

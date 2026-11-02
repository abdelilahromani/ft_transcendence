import { useState } from "react";

function App() {
  const [data, setData] = useState<
    { id: string; title: string }[] | null | undefined
  >(undefined);

  async function fetchTasksWithApiKey() {
    const testApiKey = "tr_test_ayoub_123456789";

    try {
      const response = await fetch(
        "/api/public/tasks",
        {
          headers: {
            Authorization: `Bearer ${testApiKey}`,
          },
        },
      );

      const _data = await response.json();

      setData(_data?.tasks || null);

      console.log("Status:", response.status);
      console.log("Response:", _data);
    } catch (error) {
      console.error("Request failed:", error);
      setData(null);
    }
  }

  return (
    <>
      <h1 className="text-3xl font-bold text-center p-10">
        Hello Ouedzem!
      </h1>

      <div className="flex justify-center">
        <button
          onClick={fetchTasksWithApiKey}
          className="cursor-pointer px-4 py-2 border rounded"
        >
          Test Public API
        </button>
      </div>

      <div className="max-w-md mx-auto mt-6 space-y-2">
        {data === undefined && (
          <p className="text-center text-gray-500">
            Click the button to load tasks
          </p>
        )}

        {data === null && (
          <p className="text-center text-red-500">
            Failed to load tasks
          </p>
        )}

        {data?.map((task) => (
          <div
            key={task.id}
            className="border rounded p-3"
          >
            {task.title}
          </div>
        ))}
      </div>
    </>
  );
}

export default App;

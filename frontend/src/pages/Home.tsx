import { Link } from "react-router-dom";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-6 text-center">
      <h1 className="text-4xl font-bold text-gray-900">Welcome to TeamRoom</h1>

      <p className="mt-4 text-gray-600">
        A simple platform for team collaboration and task management.
      </p>

      <Link
        className="mt-6 rounded-lg bg-orange-500 px-5 py-3 text-white hover:bg-orange-600"
        to="/docs/api"
      >
        View API Documentation
      </Link>
    </main>
  );
}

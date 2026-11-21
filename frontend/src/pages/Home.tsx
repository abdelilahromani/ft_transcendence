import { Link } from "react-router-dom";
import Header from "../components/Header";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#19192f]">
      <Header>
        <h1 className="text-4xl font-bold">
          The work and the conversation,
          <span className="text-orange-500">in one room.</span>
        </h1>
      </Header>

      <p className="mt-4 text-gray-600">
        A simple platform for team collaboration and task management.
      </p>

      <Link to="/docs/api">
        <button className="mt-6 mx-2 rounded-lg bg-orange-500 px-5 py-3 text-white hover:bg-orange-600">
          View API Documentation
        </button>
      </Link>

      <Link to="/app">
        <button className="mt-6 mx-2 rounded-lg bg-orange-500 px-5 py-3 text-white hover:bg-orange-600">
          Dashboard
        </button>
      </Link>

      <Link to="/login">
        <button className="mt-6 mx-2 rounded-lg bg-orange-500 px-5 py-3 text-white hover:bg-orange-600">
          Login
        </button>
      </Link>
    </div>
  );
}

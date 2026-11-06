import { Link } from "react-router-dom";
import Header from "../components/Header";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#19192f]">
      <Header>
        <h1 className="text-4xl font-bold text-gray-900">
          Welcome to TeamRoom
        </h1>
      </Header>

      <p className="mt-4 text-gray-600">
        A simple platform for team collaboration and task management.
      </p>

      <Link
        className="mt-6 rounded-lg bg-orange-500 px-5 py-3 text-white hover:bg-orange-600"
        to="/docs/api"
      >
        View API Documentation
      </Link>
    </div>
  );
}

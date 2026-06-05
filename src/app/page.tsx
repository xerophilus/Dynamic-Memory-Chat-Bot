import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <h1 className="text-3xl font-bold mb-4">Memory Engine</h1>
      <p className="text-gray-400 mb-8">Dynamic memory prototype for AI character chat</p>
      <Link
        href="/memory-test"
        className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 rounded-lg font-medium transition-colors"
      >
        Open Memory Test
      </Link>
    </main>
  );
}

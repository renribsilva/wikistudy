import Link from "next/link";

const tools = [
  {
    title: "Gules",
    description: "Ferramentas para consulta e análise de verbos.",
    href: "/dashboard/tools/gules",
  },
];

export default function Tools() {
  return (
    <main>
      <h1>Ferramentas</h1>

      <div>
        {tools.map((tool) => (
          <Link key={tool.href} href={tool.href}>
            <h2>{tool.title}</h2>
            <p>{tool.description}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}

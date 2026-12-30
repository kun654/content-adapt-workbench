import { listProjects } from "@/lib/projects/service";

export async function GET() {
  const projects = await listProjects();
  return Response.json(
    {
      projects: projects.map((project) => ({
        id: project.id,
        title: project.title,
        status: project.status,
        updatedAt: project.updatedAt.toISOString(),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

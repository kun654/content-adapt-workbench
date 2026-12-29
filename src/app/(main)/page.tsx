import { redirect } from "next/navigation";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const query = await searchParams;
  const rangeRaw = Array.isArray(query.range) ? query.range[0] : query.range;
  if (rangeRaw === "7" || rangeRaw === "30") {
    redirect(`/data?range=${rangeRaw}`);
  }
  redirect("/data");
}

import { EmptyState } from "@/components/app/EmptyState";

/** Stand-in for owner tabs whose build step has not run yet. */
export default function SectionPlaceholder({ title, body }: { title: string; body: string }) {
  return (
    <>
      <h1 className="font-display text-heading">{title}</h1>
      <EmptyState title={title} body={body} />
    </>
  );
}

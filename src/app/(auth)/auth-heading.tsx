export function AuthHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-7 space-y-1.5">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

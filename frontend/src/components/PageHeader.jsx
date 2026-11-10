export default function PageHeader({ title, subtitle, action, level = 1 }) {
  const Heading = `h${level}`
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <Heading className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">{title}</Heading>
        {subtitle && <div className="mt-1 text-sm text-muted-foreground">{subtitle}</div>}
      </div>
      {action && <div className="flex flex-wrap gap-2 sm:shrink-0">{action}</div>}
    </div>
  )
}

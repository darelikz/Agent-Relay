interface ContentHeaderProps {
  description?: string;
  title: string;
}

export function ContentHeader({ description, title }: ContentHeaderProps) {
  return (
    <header className="content-header">
      <h2>{title}</h2>
      {description ? <p>{description}</p> : null}
    </header>
  );
}

import { FolderPlus, Layers } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  EnvironmentBadge,
} from '../../../components/ui/index.js';

export function ProjectsEmptyState({ onCreateProject }) {
  return (
    <Card className="mx-auto max-w-2xl">
      <CardContent className="flex flex-col items-center px-6 py-12 text-center sm:px-10">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-bg-secondary text-accent-text">
          <Layers className="h-6 w-6" aria-hidden="true" />
        </div>

        <h2 className="text-xl font-semibold tracking-tight text-text">
          Create your first project
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary">
          Group feature flags and typed runtime configuration inside a project. Each
          project includes isolated environments out of the box.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <EnvironmentBadge environment="development" />
          <EnvironmentBadge environment="staging" />
          <EnvironmentBadge environment="production" />
        </div>

        <Button variant="primary" size="lg" onClick={onCreateProject} className="mt-7">
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          Create your first project
        </Button>
      </CardContent>
    </Card>
  );
}

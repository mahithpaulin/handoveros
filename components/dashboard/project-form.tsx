"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  createProjectAction,
  updateProjectAction,
  type ProjectFormState,
} from "@/lib/actions/projects";
import {
  DATABASE_PROVIDERS,
  DOMAIN_PROVIDERS,
  HOSTING_PROVIDERS,
  REPOSITORY_PROVIDERS,
} from "@/lib/validations/project";
import type { Tables } from "@/types/database";

export function ProjectForm({
  project,
  clients,
}: {
  project?: Tables<"projects">;
  clients: Pick<Tables<"clients">, "id" | "full_name" | "email">[];
}) {
  const action = project ? updateProjectAction : createProjectAction;
  const [state, formAction, pending] = useActionState<ProjectFormState, FormData>(
    action,
    null,
  );
  const errors = state?.fieldErrors ?? {};

  const [hosting, setHosting] = useState(project?.hosting_provider ?? "vercel");
  const [repository, setRepository] = useState(
    project?.repository_provider ?? "github",
  );
  const [database, setDatabase] = useState(
    project?.database_provider ?? "supabase",
  );
  const [domainProvider, setDomainProvider] = useState(
    project?.domain_provider ?? "none",
  );

  return (
    <form action={formAction} className="space-y-6">
      {project ? <input type="hidden" name="id" value={project.id} /> : null}

      {state?.error ? (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Project basics</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Project name" htmlFor="name" error={errors.name}>
              <Input
                id="name"
                name="name"
                defaultValue={project?.name ?? ""}
                placeholder="Acme marketing site"
                required
              />
            </Field>
            <Field
              label="Website URL"
              htmlFor="websiteUrl"
              error={errors.websiteUrl}
            >
              <Input
                id="websiteUrl"
                name="websiteUrl"
                type="url"
                defaultValue={project?.website_url ?? ""}
                placeholder="https://acme.com"
                required
              />
            </Field>
            <Field
              label="Client"
              htmlFor="clientId"
              error={errors.clientId}
              hint={
                clients.length === 0
                  ? "No clients yet. You can register the project and assign a client later."
                  : "The handover invitation is sent to this client's email."
              }
              className="sm:col-span-2"
            >
              <Select
                id="clientId"
                name="clientId"
                defaultValue={project?.client_id ?? ""}
              >
                <option value="">No client assigned yet</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.full_name} · {client.email}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Description"
              htmlFor="description"
              error={errors.description}
              optional
              className="sm:col-span-2"
            >
              <Textarea
                id="description"
                name="description"
                defaultValue={project?.description ?? ""}
                placeholder="What the website does, what the client is receiving, and any handover context."
                rows={3}
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Hosting, code and database</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Hosting provider"
              htmlFor="hostingProvider"
              error={errors.hostingProvider}
            >
              <Select
                id="hostingProvider"
                name="hostingProvider"
                value={hosting}
                onChange={(event) => setHosting(event.target.value)}
              >
                {HOSTING_PROVIDERS.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </Select>
            </Field>
            {hosting === "vercel" ? (
              <Field
                label="Vercel project ID"
                htmlFor="vercelProjectId"
                error={errors.vercelProjectId}
                hint="Found in Vercel → Project → Settings."
                optional
              >
                <Input
                  id="vercelProjectId"
                  name="vercelProjectId"
                  defaultValue={project?.vercel_project_id ?? ""}
                  placeholder="prj_…"
                />
              </Field>
            ) : null}

            <Field
              label="Repository provider"
              htmlFor="repositoryProvider"
              error={errors.repositoryProvider}
            >
              <Select
                id="repositoryProvider"
                name="repositoryProvider"
                value={repository}
                onChange={(event) => setRepository(event.target.value)}
              >
                {REPOSITORY_PROVIDERS.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </Select>
            </Field>
            {repository === "github" ? (
              <Field
                label="GitHub repository"
                htmlFor="repoFullName"
                error={errors.repoFullName}
                hint="Owner/repository, for example acme/website."
              >
                <Input
                  id="repoFullName"
                  name="repoFullName"
                  defaultValue={project?.repo_full_name ?? ""}
                  placeholder="acme/website"
                />
              </Field>
            ) : null}

            <Field
              label="Database provider"
              htmlFor="databaseProvider"
              error={errors.databaseProvider}
            >
              <Select
                id="databaseProvider"
                name="databaseProvider"
                value={database}
                onChange={(event) => setDatabase(event.target.value)}
              >
                {DATABASE_PROVIDERS.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </Select>
            </Field>
            {database === "supabase" ? (
              <Field
                label="Supabase project reference"
                htmlFor="supabaseProjectRef"
                error={errors.supabaseProjectRef}
                hint="The reference is in the Supabase project URL."
                optional
              >
                <Input
                  id="supabaseProjectRef"
                  name="supabaseProjectRef"
                  defaultValue={project?.supabase_project_ref ?? ""}
                  placeholder="abcdefghijklmnopqrst"
                />
              </Field>
            ) : null}
          </div>

          <Separator />

          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Domain registrar"
              htmlFor="domainProvider"
              error={errors.domainProvider}
            >
              <Select
                id="domainProvider"
                name="domainProvider"
                value={domainProvider}
                onChange={(event) => setDomainProvider(event.target.value)}
              >
                {DOMAIN_PROVIDERS.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </Select>
            </Field>
            {domainProvider !== "none" ? (
              <Field
                label="Domain name"
                htmlFor="domainName"
                error={errors.domainName}
                hint="Without protocol or path, for example acme.com."
              >
                <Input
                  id="domainName"
                  name="domainName"
                  defaultValue={project?.domain_name ?? ""}
                  placeholder="acme.com"
                />
              </Field>
            ) : null}
          </div>

          <Alert variant="info">
            <AlertDescription>
              Provider access is requested separately from you and your client
              during the handover. This form only stores project metadata — never
              passwords or API tokens.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild type="button" variant="outline">
          <Link
            href={project ? `/dashboard/projects/${project.id}` : "/dashboard/projects"}
          >
            Cancel
          </Link>
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending ? "Saving…" : project ? "Save changes" : "Register project"}
        </Button>
      </div>
    </form>
  );
}

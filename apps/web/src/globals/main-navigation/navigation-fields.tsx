"use client";

import {
  ArrayField,
  SelectInput,
  useField,
  usePayloadAPI,
  useRowLabel,
} from "@payloadcms/ui";
import type {
  ArrayFieldClientProps,
  RelationshipFieldClientProps,
} from "payload";
import { createContext, use } from "react";
import type {
  MainNavigationItem,
  MainNavigationTopicConfig,
  Page,
  Topic,
} from "@payload-types";
import { menuPages } from "./menu-pages";

type Category = NonNullable<MainNavigationTopicConfig["categories"]>[number];
type PageLink = NonNullable<Category["pages"]>[number];
type Directory = {
  pages?: Pick<Page, "id" | "title" | "path">[];
  topics?: Pick<Topic, "id" | "title">[];
};
const Labels = createContext<Directory>({});

// Collapsed rows only get IDs. Fetch published labels once for the whole menu.
export function MenuItems(props: ArrayFieldClientProps) {
  const [pages] = usePayloadAPI("/api/pages", {
    initialParams: {
      depth: 0,
      pagination: false,
      sort: "title",
      where: menuPages,
      select: { title: true, path: true },
    },
  });
  const [topics] = usePayloadAPI("/api/topics", {
    initialParams: { depth: 0, pagination: false, select: { title: true } },
  });
  return (
    <Labels value={{ pages: pages.data.docs, topics: topics.data.docs }}>
      {(pages.isError || topics.isError) && (
        <p role="alert">Could not load menu labels. Reload to try again.</p>
      )}
      <ArrayField {...props} />
    </Labels>
  );
}

// Payload's relationship drawer searches drafts without language fallback.
// Reuse the published labels so the search results match the public menu.
export function PageDestination(props: RelationshipFieldClientProps) {
  const { pages } = use(Labels);
  const { path, value, setValue, disabled, showError } = useField<string>({
    potentiallyStalePath: props.path,
  });
  return (
    <SelectInput
      name={props.field.name}
      path={path}
      label="Page"
      required
      placeholder="Search by title or path"
      options={
        pages?.map((page) => ({
          label: `${page.title} · ${page.path}`,
          value: page.id,
        })) ?? []
      }
      value={pages?.some((page) => page.id === value) ? value : undefined}
      isClearable={false}
      readOnly={props.readOnly || disabled || !pages?.length}
      showError={showError}
      onChange={(option) => {
        if (!Array.isArray(option)) setValue(option.value);
      }}
    />
  );
}

export function DestinationLabel() {
  const { data } = useRowLabel<MainNavigationItem[number] | PageLink>();
  const { pages, topics } = use(Labels);
  if ("type" in data && data.type === "topic") {
    const topic = data.topicConfig?.topic;
    if (!topic) return <>Choose a topic</>;
    const heading =
      typeof topic === "string" ? topics?.find((t) => t.id === topic) : topic;
    return (
      <strong>
        {heading?.title ?? (topics ? "Topic unavailable" : "Loading…")}
      </strong>
    );
  }

  const page = "page" in data ? data.page : data.pageConfig?.page;
  if (!page) return <>Choose a page</>;
  const target =
    typeof page === "string" ? pages?.find((p) => p.id === page) : page;
  if (!target) return <>{pages ? "Page unavailable" : "Loading…"}</>;
  return (
    <span>
      <strong>{target.title}</strong> · {target.path}
    </span>
  );
}

export function CategoryLabel() {
  const { data } = useRowLabel<Category>();
  return <strong>{data.title || "New category"}</strong>;
}

export function ExternalLabel() {
  const { data } =
    useRowLabel<NonNullable<Category["externalLinks"]>[number]>();
  return (
    <span>
      <strong>{data.title || "New external link"}</strong> {data.href}
    </span>
  );
}

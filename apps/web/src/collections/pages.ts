import { ValidationError } from "payload";
import type {
  CollectionConfig,
  Field,
  FieldHook,
  FieldHookArgs,
  FilterOptions,
} from "payload";
import { routing, type Locale } from "@i18n/routing";
import type { Page } from "@payload-types";
import { publishedAndVisibleOrSignedIn } from "../access/published-and-visible-or-signed-in";
import { signedIn } from "../access/signed-in";
import { env } from "../env";
import { iconField } from "../fields/icon-field";
import { revalidateCollection } from "../hooks/revalidate-collection";
import { getLocale } from "../util";
import { generatePreviewUrl } from "../util/preview";

type Paths = Partial<Record<Locale, Page["path"]>>;

function slugError(message: string) {
  return new ValidationError({
    collection: "pages",
    errors: [{ path: "slug", message }],
  });
}

const formatPath: FieldHook<Page, Page["path"] | Paths> = async ({
  data,
  originalDoc,
  req,
  siblingDocWithLocales,
}) => {
  if (!data?.slug) {
    // An incomplete draft must not claim a path supplied by the client.
    if (data) delete data.path;
    return undefined;
  }

  const locale = getLocale(req);
  const topic = data.topic
    ? await req.payload.findByID({
        collection: "topics",
        id: data.topic.value as string,
        locale,
        depth: 0,
      })
    : null;
  // Payload types localized fields as strings even for locale=all.
  const slugs =
    locale === "all"
      ? (data.slug as unknown as Paths)
      : { [locale]: data.slug };
  const topics =
    locale === "all"
      ? (topic?.slug as unknown as Paths | undefined)
      : { [locale]: topic?.slug };
  const paths: Paths = {};
  const draft = data._status === "draft";

  for (const language of routing.locales) {
    // Publishing also promotes the other language's draft. Check its stored
    // path without rewriting it when only one translation is being edited.
    let path: Page["path"];
    if (language in slugs) {
      const slug = slugs[language];
      if (!slug) continue;
      const topicSlug = topics?.[language];
      path = topicSlug
        ? `/${language}/${topicSlug}/${slug}`
        : `/${language}/${slug}`;
      paths[language] = path;
    } else {
      if (draft) continue;
      path = (siblingDocWithLocales?.path as Paths | undefined)?.[language];
      if (!path) {
        if ((siblingDocWithLocales?.slug as Paths | undefined)?.[language]) {
          throw slugError(
            `Check the ${language.toUpperCase()} slug before publishing. It has no available URL.`,
          );
        }
        continue;
      }
    }

    const alternatives = draft ? [] : [2, 3, 4, 5].map((n) => `${path}-${n}`);
    const { docs } = await req.payload.find({
      collection: "pages",
      locale: language,
      fallbackLocale: false,
      depth: 0,
      select: { path: true },
      pagination: false,
      where: {
        ...(originalDoc?.id && { id: { not_equals: originalDoc.id } }),
        [`path.${language}`]: { in: [path, ...alternatives] },
      },
    });
    const conflict = docs.find((page) => page.path === path);
    if (!conflict) continue;

    if (draft) {
      // New drafts are inserted into pages under the same sparse unique
      // indexes as published pages. Preserve the slug without claiming a URL.
      delete paths[language];
      delete data.path;
      continue;
    }

    const available = alternatives.find(
      (candidate) => !docs.some((page) => page.path === candidate),
    );
    const suggestion = available ? ` Try “${available.split("/").pop()}”.` : "";
    const edit = `/admin/collections/pages/${conflict.id}?locale=${language}`;
    throw slugError(
      `${path} is already in use. Choose a different ${language.toUpperCase()} slug.${suggestion} ${edit}`,
    );
  }

  return locale === "all" ? paths : paths[locale];
};

const filterCyclicPages: FilterOptions<Page> = ({ data }) => ({
  id: {
    not_equals: data.id,
  },
});

const standardPageFields = [
  {
    name: "tableOfContents",
    type: "select",
    required: true,
    defaultValue: "all",
    options: [
      {
        label: "Show all headings",
        value: "all",
      },
      {
        label: "Show only top-level headings",
        value: "top-level",
      },
      {
        label: "Hide table of contents",
        value: "none",
      },
    ],
    admin: {
      position: "sidebar",
    },
  },
  {
    name: "content",
    type: "richText",
    localized: true,
    required: true,
  },
] satisfies Field[];

const redirectFields = [
  {
    name: "redirectToPage",
    type: "relationship",
    relationTo: "pages",
    required: true,
    filterOptions: filterCyclicPages,
  },
] satisfies Field[];

const externalRedirectFields = [
  {
    name: "externalLink",
    type: "text",
    required: true,
    validate: (value: unknown) => {
      try {
        // eslint-disable-next-line no-new -- we want to throw an error if the URL is invalid
        new URL(value as string);
      } catch {
        return "Invalid URL";
      }

      return true;
    },
  },
] satisfies Field[];

export const Pages = {
  slug: "pages",
  // Other documents link to pages only for these fields, so populating a link never ships
  // a page's whole content to the client (it once made every page carry ~500 KB of them)
  defaultPopulate: {
    title: true,
    path: true,
    icon: true,
    description: true,
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "path"],
    listSearchableFields: ["path", "title"],
    preview: generatePreviewUrl<Page>((doc) => {
      return doc.path ?? "/";
    }),
  },
  access: {
    read: publishedAndVisibleOrSignedIn,
    create: signedIn,
    update: signedIn,
    delete: signedIn,
  },
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
      localized: true,
      hooks: {
        beforeDuplicate: [
          ({ value }: FieldHookArgs<Page, string>) => {
            return value ? `${value} (Copy)` : value;
          },
        ],
      },
    },
    {
      name: "description",
      maxLength: 360,
      type: "textarea",
      localized: true,
      required: true,
    },
    {
      name: "type",
      hasMany: false,
      required: true,
      type: "select",
      defaultValue: "standard",
      options: [
        {
          label: "Standard Page",
          value: "standard",
        },
        {
          label: "Redirect to Page",
          value: "redirect",
        },
        {
          label: "Redirect to External URL",
          value: "external-redirect",
        },
        {
          label: "Special: Events List",
          value: "events-list",
        },
        {
          label: "Special: All Events List",
          value: "all-events-list",
        },
        {
          label: "Special: Weekly Newsletter",
          value: "weekly-newsletter",
        },
        {
          label: "Special: Weekly Newsletters List",
          value: "weekly-newsletters-list",
        },
      ],
    },
    iconField({ required: false }),
    ...standardPageFields.map((field) => ({
      ...field,
      admin: {
        ...field.admin,
        condition: (data: Partial<Page>) => data.type === "standard",
      },
    })),
    ...redirectFields.map((field) => ({
      ...field,
      admin: {
        condition: (data: Partial<Page>) => data.type === "redirect",
      },
    })),
    ...externalRedirectFields.map((field) => ({
      ...field,
      admin: {
        condition: (data: Partial<Page>) => data.type === "external-redirect",
      },
    })),
    {
      name: "path",
      type: "text",
      index: true,
      localized: true,
      unique: true,
      hooks: {
        beforeChange: [formatPath],
        beforeDuplicate: [
          ({ value }: FieldHookArgs) => {
            return value ? `${value}-copy` : value;
          },
        ],
      },
      admin: {
        readOnly: true,
        position: "sidebar",
      },
    },
    {
      name: "topic",
      type: "relationship",
      relationTo: ["topics"],
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "slug",
      type: "text",
      required: true,
      localized: true,
      admin: {
        components: { Error: "/src/fields/page-slug-error#PageSlugError" },
        position: "sidebar",
      },
      hooks: {
        beforeDuplicate: [
          ({ value }: FieldHookArgs<Page, string>) =>
            value ? `${value}-copy` : value,
        ],
      },
    },
    {
      name: "hidden",
      type: "checkbox",
      required: true,
      defaultValue: false,
      label: "Hide from public",
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "noIndex",
      type: "checkbox",
      defaultValue: false,
      label: "Hide from search engines",
      admin: {
        position: "sidebar",
        description: "For pages with names or photos of people, e.g. officials",
      },
    },
  ],
  versions: {
    maxPerDoc: env.NODE_ENV === "production" ? 100 : 2,
    drafts: {
      autosave: true,
    },
  },
  hooks: {
    afterChange: [revalidateCollection<Page>("pages")],
  },
} as const satisfies CollectionConfig;

import type { FilterOptions, GlobalConfig, RelationshipField } from "payload";
import type {
  MainNavigationItem,
  MainNavigationTopicConfig,
  Media,
} from "@payload-types";
import { iconField } from "../../fields/icon-field";
import { menuPages } from "./menu-pages";

const menuPage: RelationshipField = {
  name: "page",
  type: "relationship",
  relationTo: "pages",
  required: true,
  filterOptions: menuPages,
  admin: {
    components: {
      Field: "/src/globals/main-navigation/navigation-fields#PageDestination",
    },
  },
};

const filterLogos: FilterOptions<Media> = () => ({
  and: [
    {
      mediaType: {
        equals: "logo",
      },
    },
  ],
});

export const MainNavigation: GlobalConfig = {
  slug: "main-navigation",
  access: {
    read: () => true,
  },
  fields: [
    {
      name: "logo",
      type: "relationship",
      relationTo: "media",
      required: true,
      filterOptions: filterLogos,
    },
    {
      name: "items",
      type: "array",
      required: true,
      interfaceName: "MainNavigationItem",
      admin: {
        initCollapsed: true,
        description:
          "Link a page from any topic without changing its URL. Both languages share this menu, so pages need a published Finnish version.",
        components: {
          Field: "/src/globals/main-navigation/navigation-fields#MenuItems",
          RowLabel:
            "/src/globals/main-navigation/navigation-fields#DestinationLabel",
        },
      },
      fields: [
        {
          name: "type",
          type: "radio",
          options: [
            {
              label: "Page",
              value: "page",
            },
            {
              label: "Topic",
              value: "topic",
            },
          ],
          defaultValue: "page",
          admin: {
            layout: "horizontal",
          },
        },
        {
          name: "pageConfig",
          type: "group",
          admin: {
            hideGutter: true,
            condition: (_, item: MainNavigationItem[number]) =>
              item.type === "page",
          },
          fields: [{ ...menuPage }],
        },
        {
          name: "topicConfig",
          type: "group",
          admin: {
            hideGutter: true,
            condition: (_, item: MainNavigationItem[number]) =>
              item.type === "topic",
          },
          interfaceName: "MainNavigationTopicConfig",
          fields: [
            {
              name: "topic",
              type: "relationship",
              relationTo: "topics",
              required: true,
            },
            {
              name: "categories",
              type: "array",
              required: true,
              minRows: 1,
              admin: {
                initCollapsed: true,
                components: {
                  RowLabel:
                    "/src/globals/main-navigation/navigation-fields#CategoryLabel",
                },
                condition: (
                  _,
                  siblingData: Partial<MainNavigationTopicConfig>,
                ) => Boolean(siblingData.topic),
              },
              fields: [
                {
                  name: "title",
                  type: "text",
                  required: true,
                  localized: true,
                },
                {
                  name: "pages",
                  type: "array",
                  admin: {
                    initCollapsed: true,
                    components: {
                      RowLabel:
                        "/src/globals/main-navigation/navigation-fields#DestinationLabel",
                    },
                  },
                  fields: [{ ...menuPage }],
                },
                {
                  name: "externalLinks",
                  type: "array",
                  admin: {
                    initCollapsed: true,
                    components: {
                      RowLabel:
                        "/src/globals/main-navigation/navigation-fields#ExternalLabel",
                    },
                  },
                  fields: [
                    {
                      name: "title",
                      type: "text",
                      localized: true,
                      required: true,
                    },
                    {
                      name: "href",
                      type: "text",
                      required: true,
                    },
                    iconField({ required: true }),
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

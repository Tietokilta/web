import { Card } from "@tietokilta/ui";
import type React from "react";
import { type Node, type HighlightCardBlockNode } from "@lexical-types";

export function HighlightCard({
  content,
  renderContent,
}: {
  content: HighlightCardBlockNode["fields"]["content"];
  renderContent: (nodes: Node[]) => React.ReactNode;
}) {
  return (
    <Card className="not-prose text-black">
      {renderContent(content.root.children)}
    </Card>
  );
}

import {Tabs, TabsList, TabsTrigger, TabsContent} from "../ui/shadcn/tabs";
import {useState} from "react";

export function ResponseTabs({items, label = "Response views"}) {
  const [selected, setSelected] = useState("0");
  const active = items[Number(selected)] ? selected : "0";
  return <Tabs value={active} onValueChange={setSelected} className="wulin-agent-response-tabs wulin-ui-tabs">
    <TabsList aria-label={label}>{items.map((item, i) => <TabsTrigger key={i} value={String(i)} tabIndex={active === String(i) ? 0 : -1}>{item.label}</TabsTrigger>)}</TabsList>
    {items.map((item, i) => <TabsContent tabIndex={0} forceMount hidden={active !== String(i)} key={i} value={String(i)}>{item.content}</TabsContent>)}
  </Tabs>;
}

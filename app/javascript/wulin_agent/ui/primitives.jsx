import {forwardRef} from "react";
import {Button as ShadcnButton} from "./vendor/shadcn/button";
import {Input as ShadcnInput} from "./vendor/shadcn/input";
import {Card as ShadcnCard} from "./vendor/shadcn/card";
import {Badge as ShadcnBadge} from "./vendor/shadcn/badge";
import {Select, SelectTrigger, SelectValue, SelectContent, SelectItem} from "./vendor/shadcn/select";

export {Tabs, TabsList, TabsTrigger, TabsContent} from "./vendor/shadcn/tabs";
export {Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription} from "./vendor/shadcn/dialog";

export const Button = forwardRef(function Button({variant = "outline", size = "md", className = "", type = "button", ...props}, ref) {
  return <ShadcnButton ref={ref} type={type} variant={variant === "primary" ? "default" : variant} size={size} className={`wulin-ui-button ${className}`} {...props} />;
});
export const Input = ShadcnInput;
export const Card = ({as = "section", ...props}) => <ShadcnCard as={as} {...props} />;
export const Badge = (props) => <ShadcnBadge variant="outline" {...props} />;

// Values remain opaque indexes. The schema controller owns type parsing (false,
// zero, null and decimal strings must never be coerced by a visual primitive).
export function ChoiceInput({value, options, onValueChange, ...props}) {
  const encode = (v) => v === "" ? "__empty__" : v;
  const selected = options.find((option) => option.value === value);
  return <Select value={encode(value)} disabled={props.disabled} onValueChange={(v) => onValueChange(v === "__empty__" ? "" : v)}>
    <SelectTrigger {...props}><SelectValue>{selected?.label}</SelectValue></SelectTrigger>
    <SelectContent>
      {options.map((option) => <SelectItem key={option.value} value={encode(option.value)} disabled={option.disabled}>{option.label}</SelectItem>)}
    </SelectContent>
  </Select>;
}

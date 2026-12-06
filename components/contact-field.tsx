"use client"

import { useMemo } from "react"
import { useController, type Control, type FieldValues, type Path } from "react-hook-form"
import { Mail, Phone } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { normalizeContact, formatPhoneDisplay } from "@/lib/contacts/normalize"

/** `TOut` is what the form's schema turns the values into (zod 4 keeps input and output apart). */
type ContactFieldProps<T extends FieldValues, TOut extends FieldValues = T> = {
  control: Control<T, unknown, TOut>
  name: Path<T>
  label: string
  placeholder?: string
  hint?: string
}

export function ContactField<T extends FieldValues, TOut extends FieldValues = T>({
  control,
  name,
  label,
  placeholder,
  hint,
}: ContactFieldProps<T, TOut>) {
  // Destructured on purpose: reading `field.x` off the object that also holds
  // `field.ref` makes the React Compiler treat every access as a ref read
  // during render (react-hooks/refs).
  const {
    field: { value: fieldValue, name: fieldName, onChange, onBlur, ref: inputRef },
    fieldState,
  } = useController({ control, name })
  const value = typeof fieldValue === "string" ? fieldValue : ""
  const detected = useMemo(() => normalizeContact(value), [value])

  const hintNode = detected ? (
    detected.kind === "email" ? (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Mail className="h-3 w-3" />
        {detected.value}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Phone className="h-3 w-3" />
        {formatPhoneDisplay(detected.value)}
      </span>
    )
  ) : hint ? (
    <span className="text-xs text-muted-foreground">{hint}</span>
  ) : null

  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={fieldName}
        placeholder={placeholder}
        autoComplete="off"
        suppressHydrationWarning
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        ref={inputRef}
      />
      {hintNode}
      {fieldState.error ? (
        <p className="text-xs text-destructive" role="alert">
          {fieldState.error.message}
        </p>
      ) : null}
    </div>
  )
}

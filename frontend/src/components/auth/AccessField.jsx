import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export default function AccessField({ label, icon: Icon, type = "text", children, ...props }) {
  const [revealed, setRevealed] = useState(false);
  const password = type === "password";
  const VisibilityIcon = revealed ? EyeOff : Eye;

  return (
    <div className="access-field">
      <label htmlFor={props.id}>{label}</label>
      <div className="access-field-control">
        {Icon && <Icon className="access-field-icon" size={18} strokeWidth={1.75} aria-hidden="true" />}
        {children ? (
          <>
            <select {...props}>{children}</select>
            <ChevronDown size={17} className="access-select-icon" aria-hidden="true" />
          </>
        ) : (
          <input {...props} type={revealed ? "text" : type} />
        )}
        {password && (
          <button
            type="button"
            className="access-icon-button access-reveal"
            aria-label={`${revealed ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`}
            aria-controls={props.id}
            onClick={() => setRevealed((visible) => !visible)}
          >
            <VisibilityIcon size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

// The one button (ui brief 2.1). Variants map onto the .btn classes in global.css.
export default function Button({ variant = "primary", className = "", type = "button", ...props }) {
  const v = variant === "danger-quiet" ? "danger quiet" : variant;
  return <button type={type} className={`btn ${v} ${className}`.trim()} {...props} />;
}

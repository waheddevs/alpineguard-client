export const filterKeys = [
  "status",
  "severity",
  "type",
  "cameraId",
  "from",
  "to",
] as const;
export function incidentParams(input: URLSearchParams, pagination = true) {
  const params = new URLSearchParams();
  for (const key of filterKeys) {
    const value = input.get(key);
    if (value) params.set(key, value);
  }
  if (pagination) {
    const page = Number(input.get("page"));
    params.set(
      "page",
      String(Number.isSafeInteger(page) && page > 0 ? page : 1),
    );
    params.set("pageSize", "20");
  }
  return params;
}
export function safeReturnPath(value: string | null) {
  if (
    !value ||
    !/^\/(overview|monitoring|incidents)(\?|$)/.test(value) ||
    /[\\\r\n]/.test(value)
  )
    return "/overview";
  return value;
}

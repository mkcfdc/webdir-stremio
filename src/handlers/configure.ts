import type { Config } from "../utils/parseUserConfig.ts";

export function configureFormHtml(
  message = "",
  cfg?: Partial<Config>,
): Response {
  const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Configure Rapid Seedbox Addon</title></head>
<body style="font-family: sans-serif; padding:2rem;">
  <h1>Configure Rapid Seedbox Addon</h1>
  <form method="POST">
    <label>
      Dashboard URL:<br>
      <input name="dashboardUrl" type="url" value="${cfg?.dashboardUrl ?? ""}" required style="width:300px"/>
    </label><br><br>
    <label>
      Username (optional):<br>
      <input name="username" type="text" value="${cfg?.username ?? ""}" style="width:300px"/>
    </label><br><br>
    <label>
      Password (optional):<br>
      <input name="password" type="password" value="${cfg?.password ?? ""}" style="width:300px"/>
    </label><br><br>
    <button type="submit">Generate Manifest URL</button>
  </form>
  <div style="margin-top:1rem; color: green;">
    ${message}
  </div>
</body>
</html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
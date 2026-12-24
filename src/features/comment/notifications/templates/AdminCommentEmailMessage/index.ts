import { clientEnv } from "@/env/client";
import {
  getCommentTarget,
  type CommentNotification,
  type CommentNotificationSetting,
} from "@/features/comment/notifications/comment-notification";

type AdminMessageEmailProps = {
  currentComment: CommentNotification;
  setting: CommentNotificationSetting;
};

/** Escape every data value before inserting it into HTML text or attributes. */
function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function httpUrl(value: string | null | undefined) {
  if (!value) return null;
  const url = new URL(value);
  return url.protocol === "http:" || url.protocol === "https:"
    ? url.toString()
    : null;
}

/** Render the single administrator email without the React Email dependency chain. */
export default function renderAdminCommentEmail({
  currentComment,
  setting,
}: AdminMessageEmailProps): string {
  const { postTitle, postLink } = getCommentTarget(currentComment);
  const siteName = escapeHtml(setting.siteName?.zh ?? "");
  const author = escapeHtml(currentComment.author);
  const title = escapeHtml(postTitle);
  const previewText = currentComment.customId
    ? title
    : `${siteName}有一条新的评论`;
  const heading = currentComment.customId
    ? `${title}，${author}发表了新的评论:`
    : `${author}在[${siteName}]的文章[${title}]上发表了新的评论:`;
  const link = httpUrl(postLink);
  const siteUrl = httpUrl(clientEnv.NEXT_PUBLIC_SITE_URL);
  const logoUrl = siteUrl
    ? new URL(
        "static/images/logo.192.png",
        `${siteUrl.replace(/\/+$/, "")}/`,
      ).toString()
    : null;
  const footerStyle = `color:#6b7280;background-repeat:no-repeat;background-position:right;background-size:contain;${logoUrl ? `background-image:url(${JSON.stringify(logoUrl)});` : ""}`;

  return `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0 auto;font-family:Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${previewText}</div>
<div style="border-top:10px solid #eee;border-image:repeating-linear-gradient(-45deg,transparent 0,transparent 1em,#ffc9c7 0,#ffc9c7 2em,#dcedff 0,#dcedff 4em) 20;margin:20px auto;padding:20px;max-width:896px;background:white;box-shadow:0 4px 6px rgba(0,0,0,.1)">
<h1 style="color:black;font-size:20px;font-weight:normal;text-align:left">管理员，您好</h1>
<p>${heading}</p>
<p style="border:2px dashed #d1d5db;background:#f3f4f6;padding:8px;white-space:pre-wrap">${escapeHtml(currentComment.content)}</p>
<hr>
<div style="${escapeHtml(footerStyle)}">
${link ? `<p>您可以点击 <a href="${escapeHtml(link)}">查看完整的回复内容</a></p>` : ""}
<p>欢迎再次光临 ${siteName}</p>
</div></div></body></html>`;
}

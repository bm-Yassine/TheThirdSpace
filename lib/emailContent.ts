import { escapeHtml } from './eventPreview';

/**
 * What the emails look like. Pure, so the escaping can be tested: titles and
 * names in them were typed by strangers.
 *
 * Tables and inline styles because that is what mail apps understand. Light,
 * with a dark version for the ones that follow the phone's setting.
 */

export type EmailCard = { title: string; line: string; url: string; imageUrl?: string };

export type EmailContent = {
  title: string;
  body?: string;
  button?: { label: string; url: string };
  cards?: EmailCard[];
  /** Why this person is getting it. */
  why: string;
  unsubscribeUrl?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const LOGO = 'https://thethirdspaceapp.com/icons/icon-192.png';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Only our own pages, and pictures over https: never a javascript: or data: URL. */
const safeUrl = (url: string) => (/^https:\/\/[^\s"'<>]+$/.test(url) ? url : 'https://thethirdspaceapp.com');

const button = (label: string, url: string) =>
  `<a href="${escapeHtml(safeUrl(url))}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#4F46E5;color:#ffffff;font:600 16px ${FONT};text-decoration:none">${escapeHtml(label)}</a>`;

const card = ({ title, line, url, imageUrl }: EmailCard) => `
<tr><td style="padding:0 0 12px">
  <a href="${escapeHtml(safeUrl(url))}" style="text-decoration:none">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="background:#ffffff;border-radius:18px;border:1px solid #E4DFD6">
    <tr>
      ${imageUrl ? `<td width="84" style="padding:12px 0 12px 12px"><img src="${escapeHtml(safeUrl(imageUrl))}" width="72" height="72" alt="" style="display:block;border-radius:12px;object-fit:cover"></td>` : ''}
      <td style="padding:14px 16px">
        <div class="ink" style="font:600 17px ${FONT};color:#15172A">${escapeHtml(title)}</div>
        <div class="soft" style="font:14px/1.5 ${FONT};color:#4A4D63;padding-top:3px">${escapeHtml(line)}</div>
      </td>
    </tr>
  </table></a>
</td></tr>`;

export const renderEmail = (content: EmailContent): RenderedEmail => {
  const { title, body, cards = [], why, unsubscribeUrl } = content;
  // A subject with a line break in it could add headers of its own.
  const subject = title.replace(/\s+/g, ' ').trim().slice(0, 140);

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(subject)}</title>
<style>@media (prefers-color-scheme:dark){.page{background:#0B0F1A!important}.card{background:#161B2C!important;border-color:#2A3046!important}.ink{color:#F5F6FB!important}.soft{color:#B4B9CC!important}}</style>
</head>
<body class="page" style="margin:0;background:#F5F2EC">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="page" style="background:#F5F2EC"><tr><td align="center" style="padding:32px 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
<tr><td style="padding:0 0 22px"><img src="${LOGO}" width="48" height="48" alt="The Third Space" style="display:block;border-radius:13px"></td></tr>
<tr><td class="ink" style="font:700 26px/1.2 ${FONT};color:#15172A;padding:0 0 10px">${escapeHtml(title)}</td></tr>
${body ? `<tr><td class="soft" style="font:16px/1.55 ${FONT};color:#4A4D63;padding:0 0 22px">${escapeHtml(body)}</td></tr>` : ''}
${cards.map(card).join('')}
${content.button ? `<tr><td style="padding:6px 0 28px">${button(content.button.label, content.button.url)}</td></tr>` : ''}
<tr><td class="soft" style="font:13px/1.6 ${FONT};color:#6A6D82;padding:14px 0 0;border-top:1px solid #DDD7CC">
${escapeHtml(why)}${unsubscribeUrl ? ` <a href="${escapeHtml(safeUrl(unsubscribeUrl))}" class="soft" style="color:#4A4D63">Stop these emails</a>.` : ''}
</td></tr>
</table></td></tr></table>
</body></html>`;

  const text = [
    title,
    body,
    ...cards.map((item) => `${item.title}\n${item.line}\n${item.url}`),
    content.button && `${content.button.label}: ${content.button.url}`,
    [why, unsubscribeUrl && `Stop these emails: ${unsubscribeUrl}`].filter(Boolean).join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n');

  return { subject, html, text };
};

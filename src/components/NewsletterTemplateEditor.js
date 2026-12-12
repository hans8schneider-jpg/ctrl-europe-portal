import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import grapesjs from 'grapesjs'
import newsletterPreset from 'grapesjs-preset-newsletter'
import 'grapesjs/dist/css/grapes.min.css'

export const WELCOME_TEMPLATE_NAME = 'Přihlášení k newsletteru'
export const WELCOME_TEMPLATE_SUBJECT = 'Jste přihlášeni — CTRL Europe'

export const WELCOME_TEMPLATE_HTML = `<!DOCTYPE html>
<html lang="cs">
  <head>
    <meta charset="UTF-8" />
    <title>Jste přihlášeni.</title>
    <style type="text/css">
      html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; }
      body { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
      table, td { border-collapse: collapse; }
      img { border: 0; line-height: 100%; outline: none; text-decoration: none; }
      a { text-decoration: none; }
      @media only screen and (max-width: 620px) {
        .email-outer { padding: 20px 12px 28px !important; }
        .email-hero { padding: 22px 18px 20px !important; border-radius: 10px 10px 0 0 !important; }
        .email-body { padding: 22px 18px !important; border-radius: 0 0 10px 10px !important; }
        .email-headline { font-size: 24px !important; line-height: 1.2 !important; }
        .email-summary { padding: 16px !important; }
        .email-row-label, .email-row-value { display: block !important; width: 100% !important; }
        .email-cta-cell { display: block !important; width: 100% !important; padding: 0 0 10px !important; }
        .email-cta-link { display: block !important; text-align: center !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:#f5f5f3;font-family:Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#0b1020;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f3;width:100%;">
      <tr>
        <td class="email-outer" align="center" style="padding:40px 20px 48px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;">
            <tr>
              <td style="padding:0 0 28px;text-align:center;">
                <a href="https://ctrleurope.com" style="text-decoration:none;">
                  <img src="https://ctrleurope.com/ctrl_logo_bez_pozadi.png" alt="CTRL Europe" width="148" style="display:inline-block;width:148px;max-width:100%;height:auto;border:0;" />
                </a>
              </td>
            </tr>
            <tr>
              <td class="email-hero" style="background:#0b1020;border-radius:12px 12px 0 0;padding:28px 32px 24px;">
                <p style="margin:0 0 10px;font-family:Geist Mono,Consolas,monospace;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:#4a7bff;">
                  <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#4a7bff;vertical-align:middle;margin-right:8px;"></span>
                  Newsletter
                </p>
                <h1 class="email-headline" style="margin:0;font-size:28px;line-height:1.1;font-weight:800;letter-spacing:-0.8px;color:#f5f5f3;">Jste přihlášeni.</h1>
              </td>
            </tr>
            <tr>
              <td class="email-body" style="background:#ffffff;border:1px solid rgba(11,16,32,0.08);border-top:none;border-radius:0 0 12px 12px;padding:32px;">
                <p style="margin:0 0 16px;font-size:16px;line-height:1.6;font-weight:600;color:#0b1020;">Ahoj,</p>
                <p style="margin:0 0 28px;font-size:15px;line-height:1.7;color:#6b7280;">Děkujeme za přihlášení k newsletteru CTRL Europe. Napíšeme, až bude něco nového ve skupinách, které jste zvolili.</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:28px;width:100%;">
                  <tr>
                    <td class="email-summary" style="background:#eff4ff;border:1px solid rgba(29,78,216,0.14);border-left:3px solid #1d4ed8;border-radius:8px;padding:20px 22px;">
                      <h2 style="margin:0 0 14px;font-size:13px;line-height:1.4;font-weight:700;color:#0b1020;">Váš odběr</h2>
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;">
                        <tr>
                          <td class="email-row-label" style="padding:10px 0;border-bottom:1px solid rgba(29,78,216,0.12);font-family:Geist Mono,Consolas,monospace;font-size:10px;font-weight:500;letter-spacing:1.5px;text-transform:uppercase;color:#1d4ed8;vertical-align:top;width:42%;">Skupiny</td>
                          <td class="email-row-value" style="padding:10px 0 10px 16px;border-bottom:1px solid rgba(29,78,216,0.12);font-size:14px;line-height:1.5;color:#0b1020;font-weight:500;">Aktuality</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.7;color:#0b1020;">Skupiny můžete změnit opětovným odesláním formuláře, nebo se odhlásit tlačítkem níže.</p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="width:auto;">
                  <tr>
                    <td class="email-cta-cell" style="border-radius:8px;background:#0b1020;">
                      <a class="email-cta-link" href="https://ctrleurope.com" style="display:inline-block;padding:14px 24px;font-size:14px;font-weight:600;color:#f5f5f3;text-decoration:none;">Navštívit web &rarr;</a>
                    </td>
                    <td class="email-cta-cell" style="padding-left:10px;">
                      <a class="email-cta-link" href="{{unsubscribe_url}}" style="display:inline-block;padding:14px 24px;font-size:14px;font-weight:600;color:#0b1020;text-decoration:none;border:1px solid rgba(11,16,32,0.18);border-radius:8px;">Odhlásit odběr &rarr;</a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 12px 0;text-align:center;">
                <p style="margin:0 0 8px;font-size:12px;line-height:1.6;color:#6b7280;">Budujeme digitální odolnost pro novou evropskou generaci.</p>
                <p style="margin:0;font-family:Geist Mono,Consolas,monospace;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#9ca3af;">CTRL Europe · <a href="https://ctrleurope.com" style="color:#4a7bff;text-decoration:none;">ctrleurope.com</a></p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

const UNSUBSCRIBE_LINK = '<a href="{{unsubscribe_url}}">Odhlásit odběr</a>'

const inputCls = 'w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] max-[900px]:text-[16px] max-[900px]:py-3 font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)]'

const tabCls = (active) =>
  `py-2.5 px-5 max-[900px]:min-h-11 max-[900px]:flex-1 max-[900px]:px-3 font-mono text-[10px] tracking-[2px] max-[900px]:tracking-[1px] uppercase cursor-pointer border-b-2 -mb-px transition-all duration-200 shrink-0 ${
    active ? 'text-ctrl-accent border-ctrl-accent' : 'text-ctrl-text2 border-transparent hover:text-ctrl-text'
  }`

const primaryBtnCls = 'border-0 py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed'

const dangerBtnCls = 'border border-ctrl-danger py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 bg-transparent text-ctrl-danger hover:bg-[rgba(255,51,102,0.08)] disabled:opacity-50 disabled:cursor-not-allowed'

function restorePlaceholder(html) {
  return String(html)
    .replaceAll('&#123;&#123;unsubscribe_url&#125;&#125;', '{{unsubscribe_url}}')
    .replaceAll('%7B%7Bunsubscribe_url%7D%7D', '{{unsubscribe_url}}')
    .replaceAll('%7b%7bunsubscribe_url%7d%7d', '{{unsubscribe_url}}')
}

function renderedHasMarker(rendered, marker) {
  if (rendered.includes(marker)) return true
  if (marker === '{{unsubscribe_url}}') {
    const restored = restorePlaceholder(rendered)
    return restored.includes('{{unsubscribe_url}}')
  }
  return false
}

function hasDarkHeader(rendered) {
  const value = rendered.toLowerCase().replace(/\s+/g, '')
  return value.includes('#0b1020') || value.includes('rgb(11,16,32)')
}

function hasBlueBox(rendered) {
  const value = rendered.toLowerCase().replace(/\s+/g, '')
  return value.includes('#eff4ff') || value.includes('rgb(239,244,255)')
}

export function visualKeepsSource(source, rendered) {
  if (!rendered || !rendered.trim()) return false
  const checks = ['ctrl_logo_bez_pozadi.png', 'Jste přihlášeni.', '{{unsubscribe_url}}', 'Odhlásit odběr']
  for (const marker of checks) {
    if (source.includes(marker) && !renderedHasMarker(rendered, marker)) return false
  }
  if (source.toLowerCase().includes('#0b1020') && !hasDarkHeader(rendered)) return false
  if (source.toLowerCase().includes('#eff4ff') && !hasBlueBox(rendered)) return false
  return true
}

function editorSurface(editor) {
  try {
    return `${editor.getHtml()}\n${editor.getCss()}`
  } catch {
    return ''
  }
}

function loadIntoEditor(editor, html) {
  const apply = (markup, css) => {
    editor.Components.clear()
    editor.Css.clear()
    if (css) editor.setStyle(css)
    editor.setComponents(markup)
    return visualKeepsSource(html, editorSurface(editor))
  }

  try {
    if (apply(html, '')) return true
  } catch {
    return false
  }

  try {
    const parsed = new DOMParser().parseFromString(html, 'text/html')
    const body = parsed.body?.innerHTML || ''
    if (!body.trim()) return false
    const css = [...parsed.querySelectorAll('style')].map((node) => node.textContent || '').join('\n')
    return apply(body, css)
  } catch {
    return false
  }
}

function commitOpenText(editor) {
  try {
    const editing = typeof editor.getEditing === 'function' ? editor.getEditing() : null
    if (!editing?.get?.('editable') || typeof editing.components !== 'function') return
    const view = editing.getView?.() || editing.view
    const el = view?.getChildrenContainer?.() || view?.el
    if (typeof el?.innerHTML !== 'string') return
    editing.components().resetFromString(el.innerHTML)
  } catch {
    /* export použije model, jak je */
  }
}

function inlinedHtml(editor) {
  commitOpenText(editor)
  try {
    const result = editor.runCommand('gjs-get-inlined-html')
    if (typeof result === 'string' && result.trim()) return restorePlaceholder(result)
  } catch {
    /* zdroj zůstane, jak je */
  }
  return ''
}

const presetPlugin = newsletterPreset?.default || newsletterPreset

function filledIcon(path, evenodd) {
  const rule = evenodd ? ' fill-rule="evenodd"' : ''
  return `<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor"${rule} d="${path}"/></svg>`
}

const TRASH_ICON = filledIcon('M9 3h6l1 1h4v2H4V4h4l1-1zM6 8h12v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8zm3 2h1.8v9H9v-9zm4.2 0H15v9h-1.8v-9z', true)
const SETTINGS_ICON = filledIcon('M12 15.5a3.5 3.5 0 0 1-3.5-3.5A3.5 3.5 0 0 1 12 8.5a3.5 3.5 0 0 1 3.5 3.5 3.5 3.5 0 0 1-3.5 3.5M19.43 12.97c.04-.32.07-.64.07-.97s-.03-.66-.07-1l2.11-1.63c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.3-.61-.22l-2.49 1c-.52-.4-1.06-.73-1.69-.98l-.38-2.65A.488.488 0 0 0 14 2h-4c-.25 0-.46.18-.49.42l-.37 2.65c-.63.25-1.17.59-1.69.98l-2.49-1c-.23-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64L4.57 11c-.04.34-.07.67-.07 1s.03.65.07.97l-2.11 1.66c-.19.15-.24.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1c.52.4 1.06.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.37-2.65c.63-.25 1.17-.59 1.69-.98l2.49 1c.23.09.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.66z', true)

const BUTTON_ICONS = {
  'set-device-desktop': filledIcon('M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm2 2v8h14V6H5zm3 12h8v2H8v-2z', true),
  'set-device-tablet': filledIcon('M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm2 3v12h6V5H9zm3 14.2a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2z', true),
  'set-device-mobile': filledIcon('M8 1h8a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2zm1 3v14h6V4H9zm3 16.2a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2z', true),
  'sw-visibility': filledIcon('M4 4h16v16H4V4zm3 3v10h10V7H7z', true),
  'core:component-outline': filledIcon('M4 4h16v16H4V4zm3 3v10h10V7H7z', true),
  preview: filledIcon('M12 5C7 5 2.7 8.1 1 12c1.7 3.9 6 7 11 7s9.3-3.1 11-7c-1.7-3.9-6-7-11-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', true),
  fullscreen: filledIcon('M4 4h7v2.2H6.2V11H4V4zm9 0h7v7h-2.2V6.2H13V4zM4 13h2.2v4.8H11V20H4v-7zm9.8 4.8V13H20v7h-7v-2.2h4.8z'),
  'export-template': filledIcon('M8.6 16.6 3.2 12l5.4-4.6L7.2 6 1 12l6.2 6 1.4-1.4zm6.8 0 5.4-4.6-5.4-4.6L16.8 6 23 12l-6.2 6-1.4-1.4z'),
  'gjs-open-import-template': filledIcon('M5 20h14v-2H5v2zM11 4h2v8h3.2L12 16.2 7.8 12H11V4z'),
  'gjs-toggle-images': filledIcon('M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm3 10 2.2-2.8 1.6 2 2.4-3.2L17 15H7zm1.2-6.2a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6z'),
  undo: filledIcon('M12.5 8A8.1 8.1 0 0 0 5.6 10.6L2 7v9h9l-3.6-3.6A5.8 5.8 0 0 1 12.5 11c3.5 0 6.5 2.3 7.6 5.5l2.4-.8C21.1 11 17.1 8 12.5 8z'),
  redo: filledIcon('M11.5 8c2.6 0 5 .9 6.9 2.6L22 7v9h-9l3.6-3.6A5.8 5.8 0 0 0 11.5 11c-3.5 0-6.6 2.3-7.6 5.5l-2.4-.8C2.9 11 6.9 8 11.5 8z'),
  'core:undo': filledIcon('M12.5 8A8.1 8.1 0 0 0 5.6 10.6L2 7v9h9l-3.6-3.6A5.8 5.8 0 0 1 12.5 11c3.5 0 6.5 2.3 7.6 5.5l2.4-.8C21.1 11 17.1 8 12.5 8z'),
  'core:redo': filledIcon('M11.5 8c2.6 0 5 .9 6.9 2.6L22 7v9h-9l3.6-3.6A5.8 5.8 0 0 0 11.5 11c-3.5 0-6.6 2.3-7.6 5.5l-2.4-.8C2.9 11 6.9 8 11.5 8z'),
  'canvas-clear': TRASH_ICON,
  'open-sm': filledIcon('M16.6 8.9 7.6 0 6.2 1.4l2.4 2.4L3.4 9c-.6.6-.6 1.5 0 2.1l5.5 5.5c.3.3.7.4 1.1.4s.8-.1 1.1-.4l5.5-5.5c.6-.6.6-1.5 0-2.1zM5.2 10 10 5.2 14.8 10H5.2zM19 11.5s-2 2.2-2 3.5a2 2 0 1 0 4 0c0-1.3-2-3.5-2-3.5z'),
  'open-tm': filledIcon('M10.6 13.8a4 4 0 0 1 0-5.6l2-2a4 4 0 0 1 5.6 5.6l-1.2 1.2-1.4-1.4 1.2-1.2a2 2 0 0 0-2.8-2.8l-2 2a2 2 0 0 0 0 2.8l.6.6-1.4 1.4-.6-.6zm2.8-3.6a4 4 0 0 1 0 5.6l-2 2a4 4 0 0 1-5.6-5.6l1.2-1.2 1.4 1.4-1.2 1.2a2 2 0 1 0 2.8 2.8l2-2a2 2 0 0 0 0-2.8l-.6-.6 1.4-1.4.6.6z'),
  'open-layers': filledIcon('M12 3 3 8l9 5 9-5-9-5zm-7.2 8.2L12 16l7.2-4.8 1.8 1L12 18l-9-5.8 1.8-1zm0 4L12 20l7.2-4.8 1.8 1L12 22l-9-5.8 1.8-1z'),
  'open-blocks': filledIcon('M4 4h16v16H4V4zm7 3h2v4h4v2h-4v4h-2v-4H7v-2h4V7z', true),
}

const ICON_TITLES = {
  'set-device-desktop': 'Počítač',
  'set-device-tablet': 'Tablet',
  'set-device-mobile': 'Telefon',
  'sw-visibility': 'Okraje prvků',
  'core:component-outline': 'Okraje prvků',
  preview: 'Náhled',
  fullscreen: 'Celá obrazovka',
  'export-template': 'Kód',
  'gjs-open-import-template': 'Vložit šablonu',
  'gjs-toggle-images': 'Obrázky',
  undo: 'Zpět',
  redo: 'Vpřed',
  'core:undo': 'Zpět',
  'core:redo': 'Vpřed',
  'canvas-clear': 'Vymazat plátno',
  'open-sm': 'Písmo a barvy',
  'open-tm': 'Odkaz',
  'open-layers': 'Vrstvy',
  'open-blocks': 'Přidat',
  'insert-odhlaseni': 'Odhlášení',
}

const ENGLISH_TITLES = {
  'View components': 'Okraje prvků',
  Preview: 'Náhled',
  Fullscreen: 'Celá obrazovka',
  'View code': 'Kód',
  'Open Style Manager': 'Písmo a barvy',
  Settings: 'Odkaz',
  'Open Layer Manager': 'Vrstvy',
  'Open Blocks': 'Přidat',
}

const HIDDEN_BUTTONS = new Set([
  'sw-visibility',
  'core:component-outline',
  'fullscreen',
  'export-template',
  'gjs-open-import-template',
  'gjs-toggle-images',
  'open-layers',
  'canvas-clear',
])

const HIDDEN_BLOCKS = ['sect30', 'sect37', 'quote', 'link', 'link-block', 'grid-items', 'list-items']

const BLOCK_ORDER = ['text', 'text-sect', 'image', 'button', 'divider', 'sect100', 'sect50', 'odhlaseni']

const SIMPLE_PROPS = new Set([
  'font-family',
  'font-size',
  'font-weight',
  'color',
  'text-align',
  'text-decoration',
  'background-color',
  'padding',
])

const BLOCK_LABELS = {
  sect100: 'Celá šířka',
  sect50: 'Dva sloupce',
  sect30: 'Tři sloupce',
  sect37: 'Úzký a široký',
  button: 'Tlačítko',
  divider: 'Oddělovač',
  text: 'Text',
  'text-sect': 'Odstavec',
  image: 'Obrázek',
  quote: 'Citace',
  link: 'Odkaz',
  'link-block': 'Blok odkazu',
  'grid-items': 'Karty',
  'list-items': 'Seznam',
}

const SECTOR_NAMES = {
  Dimension: 'Rozměry',
  Typography: 'Písmo',
  Decorations: 'Barvy',
}

const PROP_BY_CSS = {
  width: 'Šířka',
  height: 'Výška',
  'max-width': 'Nejširší',
  'min-height': 'Nejnižší',
  margin: 'Vnější mezera',
  padding: 'Mezera uvnitř',
  'margin-top': 'Nahoře',
  'margin-right': 'Vpravo',
  'margin-bottom': 'Dole',
  'margin-left': 'Vlevo',
  'padding-top': 'Nahoře',
  'padding-right': 'Vpravo',
  'padding-bottom': 'Dole',
  'padding-left': 'Vlevo',
  'font-family': 'Písmo',
  'font-size': 'Velikost',
  'font-weight': 'Tučnost',
  'letter-spacing': 'Rozestup',
  color: 'Barva textu',
  'line-height': 'Řádkování',
  'text-align': 'Zarovnání',
  'text-decoration': 'Podtržení',
  'font-style': 'Řez písma',
  'vertical-align': 'Svisle',
  'text-shadow': 'Stín textu',
  'background-color': 'Barva pozadí',
  'border-collapse': 'Slepit rámeček',
  'border-radius': 'Zaoblení',
  border: 'Rámeček',
  background: 'Pozadí',
  'border-width': 'Tloušťka',
  'border-style': 'Typ čáry',
  'border-color': 'Barva rámečku',
  'background-image': 'Obrázek',
  'background-repeat': 'Opakování',
  'background-position': 'Pozice',
  'background-attachment': 'Ukotvení',
  'background-size': 'Velikost',
  'border-top-left-radius': 'Levý horní',
  'border-top-right-radius': 'Pravý horní',
  'border-bottom-left-radius': 'Levý dolní',
  'border-bottom-right-radius': 'Pravý dolní',
}

const PROP_BY_LABEL = {
  Font: 'Písmo',
  Weight: 'Tučnost',
  'Font color': 'Barva textu',
  Top: 'Nahoře',
  Right: 'Vpravo',
  Bottom: 'Dole',
  Left: 'Vlevo',
  Background: 'Pozadí',
  Width: 'Tloušťka',
  Style: 'Typ čáry',
  Color: 'Barva',
  Image: 'Obrázek',
  Repeat: 'Opakování',
  Position: 'Pozice',
  Attachment: 'Ukotvení',
  Size: 'Velikost',
}

const OPTION_NAMES = {
  Left: 'Vlevo',
  Center: 'Na střed',
  Right: 'Vpravo',
  Justify: 'Do bloku',
  None: 'Žádné',
  underline: 'Podtržené',
  'Line-through': 'Přeškrtnuté',
  Normal: 'Normální',
  Italic: 'Kurzíva',
  No: 'Ne',
  Yes: 'Ano',
  left: 'Vlevo',
  center: 'Na střed',
  right: 'Vpravo',
  justify: 'Do bloku',
  none: 'Žádné',
  'line-through': 'Přeškrtnuté',
  normal: 'Normální',
  italic: 'Kurzíva',
  baseline: 'Na řádku',
  top: 'Nahoru',
  middle: 'Na střed',
  bottom: 'Dolů',
  separate: 'Ne',
  collapse: 'Ano',
}

function translateStyleProps(props) {
  if (!props || typeof props.forEach !== 'function') return
  props.forEach((prop) => {
    const css = String(prop.get('property') || '')
    const label = String(prop.get('name') || '')
    const next = PROP_BY_CSS[css] || PROP_BY_LABEL[label]
    if (next) prop.set('name', next)
    translateStyleProps(prop.get('properties'))
    const list = prop.get('list')
    if (!list || typeof list.forEach !== 'function') return
    list.forEach((item) => {
      if (!item.get || !item.set) return
      const name = item.get('name')
      const value = String(item.get('value') ?? '')
      const translated = OPTION_NAMES[name] || (!name && OPTION_NAMES[value])
      if (translated) item.set('name', translated)
    })
  })
}

function hideAdvancedStyleFields() {
  const drop = new Set([
    'width', 'height', 'max-width', 'min-height', 'margin',
    'letter-spacing', 'line-height', 'font-style', 'vertical-align', 'text-shadow',
    'border-collapse', 'border-radius', 'border', 'background',
  ])
  document.querySelectorAll('.newsletter-visual .gjs-sm-property').forEach((el) => {
    const id = [...el.classList].join(' ').match(/gjs-sm-property__([a-z0-9-]+)/)?.[1]
    if (id && drop.has(id)) el.style.display = 'none'
  })
  const names = { Rozměry: 'Mezery', Dimension: 'Mezery', Barvy: 'Pozadí', Decorations: 'Pozadí' }
  document.querySelectorAll('.newsletter-visual .gjs-sm-sector-label').forEach((el) => {
    const next = names[el.textContent.trim()]
    if (next) el.textContent = next
  })
}

function adaptEditorForUsers(editor) {
  try {
    Object.entries(BLOCK_LABELS).forEach(([id, label]) => {
      const block = editor.BlockManager.get(id)
      if (block) block.set('label', label)
    })

    HIDDEN_BLOCKS.forEach((id) => {
      if (editor.BlockManager.get(id)) editor.BlockManager.remove(id)
    })
    const blocks = editor.BlockManager.getAll()
    const models = []
    blocks.forEach((block) => models.push(block))
    models.sort((a, b) => {
      const ai = BLOCK_ORDER.indexOf(String(a.get('id') || ''))
      const bi = BLOCK_ORDER.indexOf(String(b.get('id') || ''))
      return (ai < 0 ? 50 : ai) - (bi < 0 ? 50 : bi)
    })
    blocks.reset(models)

    editor.StyleManager.getSectors().forEach((sector) => {
      const props = sector.get('properties')
      const current = sector.get('name')
      const renamed = current === 'Dimension' || current === 'Rozměry' || current === 'Mezery'
        ? 'Mezery'
        : current === 'Typography' || current === 'Písmo'
          ? 'Písmo'
          : current === 'Decorations' || current === 'Barvy' || current === 'Pozadí'
            ? 'Pozadí'
            : SECTOR_NAMES[current] || current
      sector.set('name', renamed)
      if (renamed === 'Písmo') sector.set('open', true)
      if (props && props.forEach) {
        props.forEach((prop) => {
          const css = String(prop.get('property') || '')
          if (css && !SIMPLE_PROPS.has(css)) prop.set('visible', false)
        })
        translateStyleProps(props)
      }
      let shown = false
      props?.forEach?.((prop) => {
        if (prop.get('visible') !== false) shown = true
      })
      sector.set('visible', shown)
      sector.view?.render?.()
      sector.view?.updateVisibility?.()
      props?.forEach?.((prop) => {
        if (prop.get('visible') === false) {
          prop.set('visible', true, { silent: true })
          prop.set('visible', false)
        }
        prop.view?.updateVisibility?.()
      })
    })

    document.querySelectorAll('.newsletter-visual .gjs-radio-item').forEach((item) => {
      const label = item.querySelector('label')
      const input = item.querySelector('input')
      if (!label || !input) return
      const next = OPTION_NAMES[label.textContent.trim()] || OPTION_NAMES[input.value]
      if (!next) return
      label.textContent = next
      label.classList.remove('fa', 'fa-times', 'fa-underline', 'fa-strikethrough', 'fa-font', 'fa-italic', 'fa-align-left', 'fa-align-center', 'fa-align-right', 'fa-align-justify')
    })

    const selectNames = {
      100: 'Tenké',
      200: 'Velmi lehké',
      300: 'Lehké',
      400: 'Normální',
      500: 'Střední',
      600: 'Polotučné',
      700: 'Tučné',
      800: 'Velmi tučné',
      900: 'Nejsilnější',
      none: 'Žádná',
      solid: 'Plná',
      dotted: 'Tečkovaná',
      dashed: 'Čárkovaná',
      double: 'Dvojitá',
      groove: 'Prohloubená',
      ridge: 'Vystouplá',
      inset: 'Dovnitř',
      outset: 'Ven',
    }
    document.querySelectorAll('.newsletter-visual select option').forEach((option) => {
      const next = selectNames[option.value]
      if (next) option.textContent = next
    })
    hideAdvancedStyleFields()
  } catch {
    /* popisky nejsou důvod shodit editor */
  }
}

const CANVAS_ICON_CSS = `
  .gjs-toolbar { background: #12182b; border-radius: 8px; padding: 4px; box-shadow: 0 8px 20px rgba(0,0,0,.28); }
  .gjs-toolbar-item { width: 36px; height: 34px; padding: 7px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; }
  .gjs-toolbar-item svg { width: 20px; height: 20px; display: block; }
  .gjs-toolbar-item:hover { background: rgba(255,255,255,.14); }
  .gjs-toolbar-item:last-child { color: #ff5c7a; }
  .gjs-badge { display: none !important; }
  @media (max-width: 900px) {
    .gjs-toolbar-item { width: 44px; height: 42px; padding: 9px; }
    .gjs-toolbar-item svg { width: 22px; height: 22px; }
  }
`

const NARROW_EDITOR = '(max-width: 900px)'

function editorShell(editor) {
  const container = editor.getContainer?.()
  if (!container) return null
  return container.querySelector('.gjs-editor') || container
}

function panelEl(shell, id) {
  return shell.querySelector(`.gjs-pn-${id}`)
}

function placePanel(el, parent) {
  if (!el || !parent || el.parentElement === parent) return
  parent.appendChild(el)
}

function attachMobileLayout(editor) {
  const shell = editorShell(editor)
  if (!shell) return () => {}

  const media = window.matchMedia(NARROW_EDITOR)
  let panelsHome = null
  let stacked = null
  let applying = false

  const rememberHome = () => {
    if (panelsHome) return
    const probe = panelEl(shell, 'commands') || panelEl(shell, 'options') || panelEl(shell, 'views')
    const parent = probe?.parentElement
    if (parent && !parent.classList.contains('nl-editor-tools') && !parent.classList.contains('nl-editor-side')) {
      panelsHome = parent
      panelsHome.classList.add('nl-panels-home')
    }
  }

  const ensure = () => {
    if (applying) return
    applying = true
    try {
      rememberHome()
      const narrow = media.matches
      const wasStacked = stacked
      stacked = narrow

      const cfg = editor.BlockManager?.getConfig?.()
      if (cfg) cfg.appendOnClick = narrow

      let tools = shell.querySelector(':scope > .nl-editor-tools')
      let side = shell.querySelector(':scope > .nl-editor-side')

      if (narrow) {
        if (!tools) {
          tools = document.createElement('div')
          tools.className = 'nl-editor-tools'
          shell.insertBefore(tools, shell.firstChild)
        }
        if (!side) {
          side = document.createElement('div')
          side.className = 'nl-editor-side'
          shell.appendChild(side)
        }
        placePanel(panelEl(shell, 'devices-c'), tools)
        placePanel(panelEl(shell, 'commands'), tools)
        placePanel(panelEl(shell, 'options'), tools)
        placePanel(panelEl(shell, 'views'), side)
        placePanel(panelEl(shell, 'views-container'), side)
        shell.classList.add('is-stacked')
      } else if (panelsHome) {
        ;['commands', 'options', 'devices-c', 'views', 'views-container'].forEach((id) => {
          placePanel(panelEl(shell, id), panelsHome)
        })
        tools?.remove()
        side?.remove()
        shell.classList.remove('is-stacked')
      }

      const crossed = wasStacked !== null && wasStacked !== narrow
      if (wasStacked === null ? narrow : crossed) {
        try {
          editor.refresh?.()
        } catch {
          /* přepočet plátna není důvod shodit editor */
        }
        if (narrow) {
          placePanel(panelEl(shell, 'devices-c'), shell.querySelector(':scope > .nl-editor-tools'))
          placePanel(panelEl(shell, 'commands'), shell.querySelector(':scope > .nl-editor-tools'))
          placePanel(panelEl(shell, 'options'), shell.querySelector(':scope > .nl-editor-tools'))
          placePanel(panelEl(shell, 'views'), shell.querySelector(':scope > .nl-editor-side'))
          placePanel(panelEl(shell, 'views-container'), shell.querySelector(':scope > .nl-editor-side'))
        }
      }
    } finally {
      applying = false
    }
  }

  const stopBlockDrag = (event) => {
    if (!media.matches) return
    const block = event.target?.closest?.('.gjs-block')
    if (!block) return
    event.stopPropagation()
  }

  ensure()
  const observer = new MutationObserver(() => ensure())
  if (panelsHome) observer.observe(panelsHome, { childList: true })
  media.addEventListener('change', ensure)
  shell.addEventListener('mousedown', stopBlockDrag, true)

  return () => {
    media.removeEventListener('change', ensure)
    observer.disconnect()
    shell.removeEventListener('mousedown', stopBlockDrag, true)
  }
}

function polishEditorIcons(editor) {
  const icons = editor.getConfig?.().icons
  if (icons) {
    icons.delete = TRASH_ICON
    icons.copy = filledIcon('M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z', true)
    icons.move = filledIcon('M10 9H6V6L1 11l5 5v-3h4v4h3l5-5-5-5h-3v3zm4 0V6h3l-5-5-5 5h3v3h4zm-4 6H7l5 5 5-5h-3v-3h-4v3z')
    icons.arrowUp = filledIcon('M4 12l1.4 1.4L11 7.8V20h2V7.8l5.6 5.6L20 12l-8-8-8 8z')
    icons.plus = filledIcon('M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z')
    icons.close = filledIcon('M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3 1.4 1.4z')
  }

  editor.Panels.getPanels().forEach((panel) => {
    const buttons = panel.get('buttons')
    const empty = []
    buttons.forEach((button) => {
      const id = button.get('id')
      const command = button.get('command')
      const label = button.get('label')
      if (!id && !command && !label) empty.push(button)
    })
    empty.forEach((button) => buttons.remove(button))

    const hidden = []
    buttons.forEach((button) => {
      const id = String(button.get('id') || '')
      const command = button.get('command')
      const commandId = typeof command === 'string' ? command : ''
      if (HIDDEN_BUTTONS.has(commandId) || HIDDEN_BUTTONS.has(id)) {
        hidden.push(button)
        return
      }
      const attrs = { ...(button.get('attributes') || {}) }
      const title = ICON_TITLES[commandId] || ICON_TITLES[id] || ENGLISH_TITLES[attrs.title]
      if (title) attrs.title = title
      if (title) button.set('attributes', attrs)
      const icon = BUTTON_ICONS[commandId] || BUTTON_ICONS[id]
      if (icon) button.set('label', icon)
    })
    hidden.forEach((button) => buttons.remove(button))
  })

  const retitle = () => {
    document.querySelectorAll('.newsletter-visual .gjs-pn-btn').forEach((el) => {
      const current = el.getAttribute('title') || ''
      const next = ENGLISH_TITLES[current]
      if (next) el.setAttribute('title', next)
      if (el.getAttribute('title') === 'Vymazat plátno') el.classList.add('is-danger')
    })
  }
  editor.on('load', retitle)
  window.setTimeout(retitle, 50)

  const nameToolbar = () => {
    const items = [...document.querySelectorAll('.newsletter-visual .gjs-toolbar-item')]
    const fromEnd = ['Smazat', 'Kopírovat', 'Přesunout', 'Označit okolí']
    items.reverse().forEach((item, index) => {
      if (fromEnd[index]) item.setAttribute('title', fromEnd[index])
    })
  }
  const hideTechnicalTraits = () => {
    document.querySelectorAll('.newsletter-visual .gjs-trt-trait').forEach((el) => {
      const text = el.textContent.replace(/\s+/g, ' ').trim()
      if (text.startsWith('Id') || text.startsWith('Titulek')) el.style.display = 'none'
    })
  }
  editor.on('component:selected', () => {
    window.setTimeout(nameToolbar, 0)
    window.setTimeout(hideTechnicalTraits, 0)
  })
  adaptEditorForUsers(editor)
  editor.on('load', () => adaptEditorForUsers(editor))
  window.setTimeout(() => adaptEditorForUsers(editor), 60)
}

export const NewsletterTemplateEditor = forwardRef(function NewsletterTemplateEditor({
  name: initialName,
  subject: initialSubject,
  html: initialHtml,
  canDelete,
  saving,
  compose = false,
  joined = false,
  onDirtyChange,
  onSave,
  onDelete,
}, ref) {
  const [name, setName] = useState(initialName)
  const [subject, setSubject] = useState(initialSubject)
  const [html, setHtml] = useState(initialHtml)
  const [mode, setMode] = useState('visual')
  const [importError, setImportError] = useState(false)
  const hostRef = useRef(null)
  const editorRef = useRef(null)
  const htmlRef = useRef(initialHtml)
  const nameRef = useRef(initialName)
  const subjectRef = useRef(initialSubject)
  const modeRef = useRef('visual')
  const editedHtmlRef = useRef(false)
  const dirtyRef = useRef(false)
  const onDirtyChangeRef = useRef(onDirtyChange)
  const initialRef = useRef({ name: initialName, subject: initialSubject, html: initialHtml })
  const readyRef = useRef(false)

  useEffect(() => {
    onDirtyChangeRef.current = onDirtyChange
  }, [onDirtyChange])

  const publishDirty = (nextName, nextSubject) => {
    const dirty = nextName !== initialRef.current.name
      || nextSubject !== initialRef.current.subject
      || editedHtmlRef.current
    dirtyRef.current = dirty
    onDirtyChangeRef.current?.(dirty)
  }

  const markHtmlEdited = () => {
    editedHtmlRef.current = true
    publishDirty(nameRef.current, subjectRef.current)
  }

  const currentHtml = () => {
    if (modeRef.current === 'visual' && editorRef.current) {
      const inlined = inlinedHtml(editorRef.current)
      if (inlined) return inlined
    }
    return htmlRef.current
  }

  useImperativeHandle(ref, () => ({
    isDirty: () => dirtyRef.current,
    getSnapshot: () => ({
      name: nameRef.current,
      subject: subjectRef.current,
      html: currentHtml(),
    }),
    reset: () => {
      const initial = initialRef.current
      nameRef.current = initial.name
      subjectRef.current = initial.subject
      htmlRef.current = initial.html
      editedHtmlRef.current = false
      setName(initial.name)
      setSubject(initial.subject)
      setHtml(initial.html)
      setImportError(false)
      publishDirty(initial.name, initial.subject)
      if (modeRef.current === 'visual' && editorRef.current) {
        readyRef.current = false
        const ok = loadIntoEditor(editorRef.current, initial.html)
        readyRef.current = true
        if (!ok) {
          setImportError(true)
          modeRef.current = 'html'
          setMode('html')
        }
        return
      }
      modeRef.current = 'visual'
      setMode('visual')
    },
  }))

  useEffect(() => {
    if (mode !== 'visual') return undefined
    const host = hostRef.current
    if (!host) return undefined

    let editor
    try {
      editor = grapesjs.init({
        container: host,
        height: '720px',
        width: 'auto',
        storageManager: false,
        blockManager: {
          appendOnClick: window.matchMedia(NARROW_EDITOR).matches,
        },
        noticeOnUnload: false,
        fromElement: false,
        plugins: [presetPlugin],
        canvasCss: CANVAS_ICON_CSS,
        i18n: {
          locale: 'cs',
          localeFallback: 'en',
          detectLocale: false,
          messages: {
            cs: {
              domComponents: {
                names: {
                  '': 'Blok',
                  wrapper: 'Mail',
                  text: 'Text',
                  image: 'Obrázek',
                  video: 'Video',
                  label: 'Popisek',
                  link: 'Odkaz',
                  table: 'Tabulka',
                  row: 'Řádek',
                  cell: 'Buňka',
                  tbody: 'Tělo tabulky',
                  thead: 'Hlavička tabulky',
                  tfoot: 'Patička tabulky',
                },
              },
              blockManager: {
                labels: {
                  sect100: 'Celá šířka',
                  sect50: 'Dva sloupce',
                  sect30: 'Tři sloupce',
                  sect37: 'Úzký a široký',
                  button: 'Tlačítko',
                  divider: 'Oddělovač',
                  text: 'Text',
                  'text-sect': 'Odstavec',
                  image: 'Obrázek',
                  quote: 'Citace',
                  link: 'Odkaz',
                  'link-block': 'Blok odkazu',
                  'grid-items': 'Karty',
                  'list-items': 'Seznam',
                  odhlaseni: 'Odhlášení',
                },
              },
              panels: {
                buttons: {
                  titles: {
                    preview: 'Náhled',
                    fullscreen: 'Celá obrazovka',
                    'sw-visibility': 'Okraje prvků',
                    'export-template': 'Kód',
                    'open-sm': 'Písmo a barvy',
                    'open-tm': 'Odkaz',
                    'open-layers': 'Vrstvy',
                    'open-blocks': 'Přidat',
                  },
                },
              },
              selectorManager: {
                label: 'Třídy',
                selected: 'Vybrané',
                emptyState: 'Stav',
                states: {
                  hover: 'Najetí myší',
                  active: 'Kliknutí',
                  'nth-of-type(2n)': 'Sudé a liché',
                },
              },
              styleManager: {
                empty: 'Klikni na text, tlačítko nebo obrázek.',
                layer: 'Vrstva',
                fileButton: 'Obrázky',
                sectors: {
                  dimension: 'Mezery',
                  typography: 'Písmo',
                  decorations: 'Pozadí',
                },
                options: {
                  'text-align': {
                    left: 'Vlevo',
                    center: 'Na střed',
                    right: 'Vpravo',
                    justify: 'Do bloku',
                  },
                  'text-decoration': {
                    none: 'Žádné',
                    underline: 'Podtržené',
                    'line-through': 'Přeškrtnuté',
                  },
                  'font-style': {
                    normal: 'Normální',
                    italic: 'Kurzíva',
                  },
                  'vertical-align': {
                    baseline: 'Na řádku',
                    top: 'Nahoru',
                    middle: 'Na střed',
                    bottom: 'Dolů',
                  },
                  'border-collapse': {
                    separate: 'Ne',
                    collapse: 'Ano',
                  },
                  'font-weight': {
                    100: 'Tenké',
                    200: 'Velmi lehké',
                    300: 'Lehké',
                    400: 'Normální',
                    500: 'Střední',
                    600: 'Polotučné',
                    700: 'Tučné',
                    800: 'Velmi tučné',
                    900: 'Nejsilnější',
                  },
                  'border-style': {
                    none: 'Žádná',
                    solid: 'Plná',
                    dotted: 'Tečkovaná',
                    dashed: 'Čárkovaná',
                    double: 'Dvojitá',
                    groove: 'Prohloubená',
                    ridge: 'Vystouplá',
                    inset: 'Dovnitř',
                    outset: 'Ven',
                  },
                },
                properties: {
                  'margin-top-sub': 'Nahoře',
                  'margin-right-sub': 'Vpravo',
                  'margin-bottom-sub': 'Dole',
                  'margin-left-sub': 'Vlevo',
                  'padding-top-sub': 'Nahoře',
                  'padding-right-sub': 'Vpravo',
                  'padding-bottom-sub': 'Dole',
                  'padding-left-sub': 'Vlevo',
                  'border-width-sub': 'Tloušťka',
                  'border-style-sub': 'Typ čáry',
                  'border-color-sub': 'Barva',
                  'border-top-left-radius-sub': 'Levý horní',
                  'border-top-right-radius-sub': 'Pravý horní',
                  'border-bottom-right-radius-sub': 'Pravý dolní',
                  'border-bottom-left-radius-sub': 'Levý dolní',
                  'background-image-sub': 'Obrázek',
                  'background-repeat-sub': 'Opakování',
                  'background-position-sub': 'Pozice',
                  'background-attachment-sub': 'Ukotvení',
                  'background-size-sub': 'Velikost',
                  'text-shadow-h': 'Vodorovně',
                  'text-shadow-v': 'Svisle',
                  'text-shadow-blur': 'Rozmazání',
                  'text-shadow-color': 'Barva',
                },
              },
              traitManager: {
                empty: 'Klikni na odkaz nebo obrázek.',
                label: 'Podrobnosti',
                traits: {
                  labels: {
                    id: 'Id',
                    alt: 'Co je na obrázku',
                    title: 'Titulek',
                    href: 'Kam odkaz vede',
                    target: 'Otevřít',
                    src: 'Adresa obrázku',
                  },
                  attributes: {
                    href: { placeholder: 'https://…' },
                    alt: { placeholder: 'Co je na obrázku' },
                    src: { placeholder: 'https://…' },
                  },
                  options: {
                    target: {
                      false: 'Ve stejném okně',
                      _blank: 'V novém okně',
                    },
                  },
                },
              },
            },
          },
        },
      })
    } catch {
      setImportError(true)
      modeRef.current = 'html'
      setMode('html')
      return undefined
    }

    editorRef.current = editor
    editor.BlockManager.add('odhlaseni', {
      label: 'Odhlášení',
      content: UNSUBSCRIBE_LINK,
      media: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M10.6 13.4a1 1 0 0 1 0-1.4l2.8-2.8a3 3 0 0 1 4.2 4.2l-1.4 1.4a1 1 0 1 1-1.4-1.4l1.4-1.4a1 1 0 0 0-1.4-1.4l-2.8 2.8a1 1 0 0 1-1.4 0Zm2.8-2.8a1 1 0 0 1 0 1.4l-2.8 2.8a3 3 0 0 1-4.2-4.2l1.4-1.4a1 1 0 1 1 1.4 1.4L7.8 12a1 1 0 1 0 1.4 1.4l2.8-2.8a1 1 0 0 1 1.4 0Z"/></svg>',
    })
    editor.Commands.add('insert-odhlaseni', {
      run(ed) {
        ed.addComponents(UNSUBSCRIBE_LINK)
      },
    })
    editor.Panels.addButton('options', [{
      id: 'odhlaseni',
      label: 'Odhlášení',
      command: 'insert-odhlaseni',
      attributes: { title: 'Odhlášení' },
    }])
    polishEditorIcons(editor)
    const detachLayout = attachMobileLayout(editor)

    readyRef.current = false
    let ok = false
    try {
      ok = loadIntoEditor(editor, htmlRef.current)
    } catch {
      ok = false
    }

    if (!ok) {
      detachLayout()
      editor.destroy()
      editorRef.current = null
      host.innerHTML = ''
      setImportError(true)
      modeRef.current = 'html'
      setMode('html')
      return undefined
    }

    setImportError(false)
    let baseline = editorSurface(editor)
    const onEdit = () => {
      if (!readyRef.current) return
      if (editorSurface(editor) === baseline) return
      markHtmlEdited()
    }
    editor.on('update', onEdit)
    const arm = window.setTimeout(() => {
      baseline = editorSurface(editor)
      readyRef.current = true
    }, 400)

    return () => {
      window.clearTimeout(arm)
      readyRef.current = false
      detachLayout()
      editor.destroy()
      editorRef.current = null
      host.innerHTML = ''
    }
  }, [mode])

  const switchToHtml = () => {
    if (modeRef.current === 'html') return
    const editor = editorRef.current
    if (editor) {
      const inlined = inlinedHtml(editor)
      if (inlined) {
        htmlRef.current = inlined
        setHtml(inlined)
      }
    }
    modeRef.current = 'html'
    setMode('html')
  }

  const switchToVisual = () => {
    if (modeRef.current === 'visual') return
    setImportError(false)
    modeRef.current = 'visual'
    setMode('visual')
  }

  return (
    <div className={`bg-ctrl-panel border border-ctrl-border p-5 max-[900px]:p-3.5${joined ? ' max-[900px]:border-t-0' : ''}`}>
      <p className="text-sm text-ctrl-text2 mb-4 max-[900px]:text-[13px] max-[900px]:leading-5 max-[900px]:mb-3">
        {compose ? 'Tady skládáš mail, který odejde.' : 'Tady se ukládá vzhled šablony.'}
        <span className="max-[900px]:hidden">
          {compose
            ? ' Šablona ho jen předvyplní, poslat jde i bez ní.'
            : ' Při odeslání ho můžeš použít jako výchozí, není to povinné.'}
          {mode === 'visual' && ' Klikni do textu a přepiš ho. Přidat vloží nový kus, Písmo a barvy změní označený text. Červený koš u prvku ho smaže.'}
        </span>
        {mode === 'visual' && (
          <span className="hidden max-[900px]:inline"> Klepni do textu a přepiš ho. Nový kus přidáš ťuknutím na blok dole.</span>
        )}
      </p>
      <div className={`grid gap-3 mb-4 ${compose ? '' : 'max-[900px]:grid-cols-1 sm:grid-cols-2'}`}>
        {!compose && (
          <label className="block">
            <span className="block font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5">Název</span>
            <input
              className={inputCls}
              value={name}
              maxLength={80}
              onChange={(event) => {
                const value = event.target.value
                nameRef.current = value
                setName(value)
                publishDirty(value, subjectRef.current)
              }}
            />
          </label>
        )}
        <label className="block">
          <span className="block font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5">Předmět</span>
          <input
            className={inputCls}
            value={subject}
            maxLength={120}
            onChange={(event) => {
              const value = event.target.value
              subjectRef.current = value
              setSubject(value)
              publishDirty(nameRef.current, value)
            }}
          />
        </label>
      </div>

      <div className="flex gap-0 mb-4 border-b border-ctrl-border max-[900px]:mb-3">
        <button type="button" className={tabCls(mode === 'visual')} onClick={switchToVisual}>Vzhled</button>
        <button type="button" className={tabCls(mode === 'html')} onClick={switchToHtml}>HTML</button>
      </div>

      {importError && (
        <p className="mb-3 text-sm text-ctrl-danger">Tohle HTML se nepodařilo otevřít ve vzhledu. Uprav zdroj, nebo ho vrať.</p>
      )}

      {mode === 'visual' ? (
        <div ref={hostRef} className="newsletter-visual min-h-[720px] max-[900px]:min-h-0 border border-ctrl-border bg-white" />
      ) : (
        <>
        <p className="mb-3 text-sm text-ctrl-text2">Zdroj mailu. Běžné úpravy jdou ve Vzhledu, sem jen když potřebuješ kód.</p>
        <textarea
          className={`${inputCls} font-mono text-[12px] max-[900px]:text-[16px] leading-5 min-h-[480px] max-[900px]:min-h-[280px] whitespace-pre overflow-auto`}
          value={html}
          spellCheck={false}
          onChange={(event) => {
            const value = event.target.value
            htmlRef.current = value
            setHtml(value)
            if (value !== initialRef.current.html) markHtmlEdited()
            else {
              editedHtmlRef.current = false
              publishDirty(nameRef.current, subjectRef.current)
            }
          }}
        />
        </>
      )}

      {!compose && (
        <div className="flex flex-wrap gap-2 mt-4 max-[900px]:flex-col">
          <button
            type="button"
            className={`${primaryBtnCls} max-[900px]:w-full max-[900px]:min-h-11`}
            disabled={saving}
            onClick={() => onSave?.({
              name: nameRef.current,
              subject: subjectRef.current,
              html: currentHtml(),
            })}
          >
            Uložit
          </button>
          {canDelete && (
            <button type="button" className={`${dangerBtnCls} max-[900px]:w-full max-[900px]:min-h-11`} disabled={saving} onClick={onDelete}>
              Smazat
            </button>
          )}
        </div>
      )}
    </div>
  )
})

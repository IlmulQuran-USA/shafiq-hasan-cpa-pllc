import type { Locator } from "@playwright/test";

/**
 * The contrast of a field's placeholder on the field, as the browser resolves it: the
 * color of the stylesheet's `::placeholder` rule for `.field-control` (its custom
 * property resolved on the field itself) against the field's computed background.
 */
export async function placeholderContrast(field: Locator) {
  const { found, color, background } = await field.evaluate((el) => {
    const rules: CSSStyleRule[] = [];
    const walk = (list: CSSRuleList) => {
      for (const rule of list) {
        if (rule instanceof CSSStyleRule && /\.field-control::placeholder/.test(rule.selectorText)) rules.push(rule);
        if ("cssRules" in rule && (rule as CSSGroupingRule).cssRules) walk((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) walk(sheet.cssRules);
    const declared = rules.at(-1)?.style.getPropertyValue("color").trim() ?? "";
    const varName = declared.match(/^var\((--[\w-]+)\)$/)?.[1];
    const value = varName ? getComputedStyle(el).getPropertyValue(varName).trim() : declared;
    // Let the browser turn any color syntax into rgb().
    const probe = document.createElement("span");
    probe.style.color = value;
    el.parentElement!.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return { found: rules.length, color: resolved, background: getComputedStyle(el).backgroundColor };
  });
  if (found === 0) throw new Error("No .field-control::placeholder rule in the page's stylesheets");
  const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  const lum = (c: string) => {
    const [r, g, b] = rgb(c).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(color), lum(background)].sort((a, b) => b - a);
  return { color, background, ratio: (hi + 0.05) / (lo + 0.05) };
}

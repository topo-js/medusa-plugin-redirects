import { Form } from "@medusajs/dashboard/components";
import { Input, Select } from "@medusajs/ui";
import type { UseFormReturn } from "react-hook-form";
import { getI18n, useTranslation } from "react-i18next";
import * as zod from "zod";
import { DEFAULT_STATUS_CODE, REDIRECT_STATUS_CODES } from "../../utils/paths";
import type { Redirect, RedirectInput } from "../lib/types";

// Messages resolve when validation runs, in the admin's current language.
const message = (key: string) => () => getI18n().t(key);

// Shared by CreateRedirectForm and EditRedirectForm, validated with react-hook-form.
export const schema = zod.object({
  path: zod
    .string()
    .trim()
    .min(1, { error: message("topojsRedirects.errors.pathRequired") }),
  target: zod
    .string()
    .trim()
    .min(1, { error: message("topojsRedirects.errors.targetRequired") }),
  status_code: zod.string(),
});

export type RedirectFormValues = zod.infer<typeof schema>;

export const toFormValues = (redirect?: Redirect): RedirectFormValues => ({
  path: redirect?.path ?? "",
  target: redirect?.target ?? "",
  status_code: String(redirect?.status_code ?? DEFAULT_STATUS_CODE),
});

export const toRedirectInput = (values: RedirectFormValues): RedirectInput => ({
  path: values.path.trim(),
  target: values.target.trim(),
  status_code: Number(values.status_code),
});

type Props = {
  form: UseFormReturn<RedirectFormValues>;
};

export const RedirectFormFields = ({ form }: Props) => {
  const { t } = useTranslation();

  return (
    <>
      <Form.Field
        control={form.control}
        name="path"
        render={({ field }) => (
          <Form.Item>
            <Form.Label tooltip={t("topojsRedirects.fields.pathTooltip")}>
              {t("topojsRedirects.fields.path")}
            </Form.Label>
            <Form.Control>
              <Input {...field} placeholder="/products/old-shirt" autoFocus />
            </Form.Control>
            <Form.Hint>{t("topojsRedirects.fields.pathHint")}</Form.Hint>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />
      <Form.Field
        control={form.control}
        name="target"
        render={({ field }) => (
          <Form.Item>
            <Form.Label>{t("topojsRedirects.fields.target")}</Form.Label>
            <Form.Control>
              <Input {...field} placeholder="/products/shirt" />
            </Form.Control>
            <Form.Hint>{t("topojsRedirects.fields.targetHint")}</Form.Hint>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />
      <Form.Field
        control={form.control}
        name="status_code"
        render={({ field: { onChange, ref, ...field } }) => (
          <Form.Item>
            <Form.Label>{t("topojsRedirects.fields.statusCode")}</Form.Label>
            <Form.Control>
              <Select {...field} onValueChange={onChange}>
                <Select.Trigger ref={ref}>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {REDIRECT_STATUS_CODES.map((code) => (
                    <Select.Item key={code} value={String(code)}>
                      {t(`topojsRedirects.statusCodes.${code}`)}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </Form.Control>
            <Form.Hint>{t("topojsRedirects.fields.statusCodeHint")}</Form.Hint>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />
    </>
  );
};

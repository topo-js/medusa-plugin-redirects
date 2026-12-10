import { zodResolver } from "@hookform/resolvers/zod";
import { Form, KeyboundForm } from "@medusajs/dashboard/components";
import { Button, Drawer, Heading, toast } from "@medusajs/ui";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useUpdateRedirect } from "../lib/queries";
import type { Redirect } from "../lib/types";
import {
  RedirectFormFields,
  type RedirectFormValues,
  schema,
  toFormValues,
  toRedirectInput,
} from "./redirect-form-fields";

type Props = {
  // The redirect to edit; the drawer is open while it is set.
  redirect: Redirect | null;
  onClose: () => void;
};

// Edit forms open in a Drawer, as in the Medusa admin forms guide.
export const EditRedirectForm = ({ redirect, onClose }: Props) => {
  const { t } = useTranslation();
  const { mutateAsync, isPending } = useUpdateRedirect(redirect?.id ?? "");

  const form = useForm<RedirectFormValues>({
    defaultValues: toFormValues(redirect ?? undefined),
    resolver: zodResolver(schema),
  });

  useEffect(() => {
    if (redirect) {
      form.reset(toFormValues(redirect));
    }
  }, [form, redirect]);

  const handleSubmit = form.handleSubmit(async (values) => {
    await mutateAsync(toRedirectInput(values), {
      onSuccess: () => {
        toast.success(t("topojsRedirects.toast.saved"));
        onClose();
      },
      onError: (err) =>
        toast.error(
          t("topojsRedirects.toast.saveFailed", { message: err.message }),
        ),
    });
  });

  return (
    <Drawer open={!!redirect} onOpenChange={(open) => !open && onClose()}>
      <Drawer.Content>
        <Form {...form}>
          <KeyboundForm
            onSubmit={handleSubmit}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <Drawer.Header>
              <Drawer.Title asChild>
                <Heading>{t("topojsRedirects.edit")}</Heading>
              </Drawer.Title>
            </Drawer.Header>
            <Drawer.Body className="flex max-w-full flex-1 flex-col gap-y-4 overflow-y-auto">
              <RedirectFormFields form={form} />
            </Drawer.Body>
            <Drawer.Footer>
              <div className="flex items-center justify-end gap-x-2">
                <Drawer.Close asChild>
                  <Button size="small" variant="secondary">
                    {t("actions.cancel")}
                  </Button>
                </Drawer.Close>
                <Button size="small" type="submit" isLoading={isPending}>
                  {t("actions.save")}
                </Button>
              </div>
            </Drawer.Footer>
          </KeyboundForm>
        </Form>
      </Drawer.Content>
    </Drawer>
  );
};

import { ArrowDownTray, ArrowRightMini } from "@medusajs/icons";
import {
  Badge,
  Button,
  Drawer,
  Heading,
  Table,
  Text,
  toast,
} from "@medusajs/ui";
import { type ChangeEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useImportRedirects } from "../lib/queries";
import {
  parseRedirectsFile,
  type ParsedRedirects,
} from "../lib/parse-redirects-file";

const PREVIEW_ROWS = 5;

const TEMPLATE_ROWS = [
  { path: "/products/old-shirt", target: "/products/shirt", status_code: 301 },
  { path: "/brands/foo", target: "/brands/bar", status_code: 301 },
  { path: "/black-friday", target: "/collections/sale", status_code: 302 },
];

// Files the admin can download to start from, as in the product import.
const TEMPLATES = [
  {
    name: "redirects-template.csv",
    type: "text/csv",
    body: ["path,target,status_code"]
      .concat(
        TEMPLATE_ROWS.map((r) => `${r.path},${r.target},${r.status_code}`),
      )
      .join("\n"),
  },
  {
    name: "redirects-template.json",
    type: "application/json",
    body: JSON.stringify(TEMPLATE_ROWS, null, 2),
  },
].map(({ name, type, body }) => ({
  name,
  href: `data:${type};charset=utf-8,${encodeURIComponent(body)}`,
}));

// Imports a CSV or JSON file of redirects, in a Drawer like the product import.
// Rows whose path already has a redirect replace it.
export const ImportRedirectsForm = () => {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<{ name: string } & ParsedRedirects>();
  const { mutateAsync, isPending } = useImportRedirects();

  const reset = () => {
    setFile(undefined);
    if (input.current) {
      input.current.value = "";
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    if (!picked) {
      return;
    }

    try {
      const parsed = parseRedirectsFile(await picked.text(), picked.name);
      setFile({ name: picked.name, ...parsed });
    } catch (err) {
      reset();
      toast.error(
        t("topojsRedirects.import.readFailed", {
          message: (err as Error).message,
        }),
      );
    }
  };

  const handleImport = async () => {
    if (!file?.redirects.length) {
      return;
    }

    await mutateAsync(file.redirects, {
      onSuccess: (count) => {
        toast.success(t("topojsRedirects.import.success", { count }));
        reset();
        setOpen(false);
      },
      onError: (err) =>
        toast.error(
          t("topojsRedirects.import.failed", { message: err.message }),
        ),
    });
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          reset();
        }
      }}
    >
      <Drawer.Trigger asChild>
        <Button size="small" variant="secondary">
          {t("topojsRedirects.import.action")}
        </Button>
      </Drawer.Trigger>
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title asChild>
            <Heading>{t("topojsRedirects.import.title")}</Heading>
          </Drawer.Title>
        </Drawer.Header>
        <Drawer.Body className="flex flex-1 flex-col gap-y-4 overflow-y-auto">
          <div>
            <Heading level="h2">
              {t("topojsRedirects.import.uploadTitle")}
            </Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {t("topojsRedirects.import.hint")}
            </Text>
          </div>
          <div className="flex items-center gap-x-3">
            <input
              ref={input}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="hidden"
              onChange={handleFile}
            />
            <Button
              size="small"
              variant="secondary"
              type="button"
              onClick={() => input.current?.click()}
            >
              {t("topojsRedirects.import.pick")}
            </Button>
            {file && (
              <Text size="small" className="text-ui-fg-subtle truncate">
                {file.name}
              </Text>
            )}
          </div>
          {file && (
            <div className="flex flex-col gap-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge size="2xsmall" color="green">
                  {t("topojsRedirects.import.rows", {
                    count: file.redirects.length,
                  })}
                </Badge>
                {file.skipped.length > 0 && (
                  <Badge size="2xsmall" color="orange">
                    {t("topojsRedirects.import.skipped", {
                      count: file.skipped.length,
                      lines: file.skipped.slice(0, 10).join(", "),
                    })}
                  </Badge>
                )}
              </div>
              {file.redirects.length > 0 && (
                <Table>
                  <Table.Body>
                    {file.redirects.slice(0, PREVIEW_ROWS).map((row, i) => (
                      <Table.Row key={i}>
                        <Table.Cell className="max-w-[180px] truncate">
                          {row.path}
                        </Table.Cell>
                        <Table.Cell className="w-6">
                          <ArrowRightMini className="text-ui-fg-muted" />
                        </Table.Cell>
                        <Table.Cell className="max-w-[180px] truncate">
                          {row.target}
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              )}
              <Text size="small" className="text-ui-fg-muted">
                {t("topojsRedirects.import.replaceHint")}
              </Text>
            </div>
          )}
          <div className="mt-2">
            <Heading level="h2">
              {t("topojsRedirects.import.templateTitle")}
            </Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {t("topojsRedirects.import.templateHint")}
            </Text>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {TEMPLATES.map(({ name, href }) => (
              <Button key={name} size="small" variant="secondary" asChild>
                <a href={href} download={name}>
                  <ArrowDownTray />
                  {name}
                </a>
              </Button>
            ))}
          </div>
        </Drawer.Body>
        <Drawer.Footer>
          <div className="flex items-center justify-end gap-x-2">
            <Drawer.Close asChild>
              <Button size="small" variant="secondary">
                {t("actions.cancel")}
              </Button>
            </Drawer.Close>
            <Button
              size="small"
              onClick={handleImport}
              isLoading={isPending}
              disabled={!file?.redirects.length}
            >
              {t("topojsRedirects.import.submit")}
            </Button>
          </div>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  );
};

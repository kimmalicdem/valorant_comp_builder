import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-[1440px] flex-col items-start px-4 py-24 sm:px-6">
      <p className="num text-[13px] text-fg-3">404</p>
      <h1 className="mt-2 font-display text-[48px] leading-none font-bold uppercase">Nothing on this site</h1>
      <p className="mt-4 max-w-md text-[15px] leading-relaxed text-fg-2">
        That page doesn&apos;t exist. Shared comp links look like <span className="num text-[13px]">/builder/?code=VAL-2-…</span>.
      </p>
      <ButtonLink href="/builder/" variant="primary" className="mt-6">
        Open the builder
      </ButtonLink>
    </div>
  );
}

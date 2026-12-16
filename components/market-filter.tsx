"use client";

import { parseAsStringLiteral, useQueryState } from "nuqs";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

export function MarketFilter({ markets }: { markets: { id: string; name: string }[] }) {
  const [market, setMarket] = useQueryState(
    "market",
    parseAsStringLiteral(markets.map(({ id }) => id))
      .withOptions({ history: "push", shallow: false }),
  );

  return (
    <NativeSelect
      aria-label="Market"
      className="bg-card"
      value={market ?? ""}
      onChange={(event) => void setMarket(event.target.value || null)}
    >
      <NativeSelectOption value="">All markets</NativeSelectOption>
      {markets.map(({ id, name }) => (
        <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

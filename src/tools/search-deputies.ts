import { listDeputados } from "../lib/openar-client";
import { listSittingDeputies } from "../lib/sitting-deputies";

type Input = {
  /** Part of the deputy's parliamentary name. */
  name?: string;
  /**
   * Party sigla, e.g. "PS". Institutional authors such as "Governo" are **not**
   * valid here — the deputies endpoint rejects them.
   */
  party?: string;
  /** Legislature identifier. Omit for the sitting deputies. */
  legislature?: string;
};

/** AI tool: find deputies. */
export default async function tool(input: Input) {
  const query = { q: input.name, grupo: input.party, sort: "asc", limit: 50 } as const;
  // Without a legislature the question is almost always about who is in
  // parliament now. With one, everyone who held a mandate in it is the answer.
  const page = input.legislature
    ? await listDeputados({ ...query, legislatura: input.legislature })
    : await listSittingDeputies(query);
  return {
    total: page.total,
    deputies: page.data.map((deputy) => ({
      id: deputy.id,
      name: deputy.nomeParlamentar,
      fullName: deputy.nomeCompleto,
      party: deputy.grupoParlamentar,
      constituency: deputy.circuloEleitoral,
      legislature: deputy.legislaturaId,
    })),
  };
}

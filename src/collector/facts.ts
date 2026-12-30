/** Yearly figures about each country from the World Bank (CC BY 4.0). */

import type { FactKey, Facts } from '$lib/archive/types';

export const INDICATORS: Record<FactKey, string> = {
	population: 'SP.POP.TOTL',
	gdp: 'NY.GDP.MKTP.CD',
	growth: 'NY.GDP.MKTP.KD.ZG',
	inflation: 'FP.CPI.TOTL.ZG',
	military: 'MS.MIL.XPND.CD',
	militaryShare: 'MS.MIL.XPND.GD.ZS',
	refugees: 'SM.POP.RHCR.EO'
};

export interface BankRow {
	countryiso3code: string;
	date: string;
	value: number | null;
}

export function addFigures(facts: Facts, key: FactKey, rows: BankRow[]): void {
	for (const { countryiso3code: code, date, value } of rows) {
		if (code && value !== null) {
			(facts[code] ??= {})[key] = [Number(value.toPrecision(4)), Number(date)];
		}
	}
}

/** The newest value of every figure. One that fails keeps its last values. */
export async function fetchFacts(
	before: Facts,
	json: <T>(url: string) => Promise<T>
): Promise<Facts> {
	const facts = structuredClone(before);
	let read = 0;
	for (const [key, id] of Object.entries(INDICATORS) as Array<[FactKey, string]>) {
		try {
			const [, rows] = await json<[unknown, BankRow[] | null]>(
				`https://api.worldbank.org/v2/country/all/indicator/${id}?format=json&per_page=400&mrnev=1`
			);
			addFigures(facts, key, rows ?? []);
			if (rows?.length) read++;
		} catch (error) {
			console.warn(`World Bank ${key}: ${String(error)}`);
		}
	}
	if (read === 0) throw new Error('No figures');
	return facts;
}

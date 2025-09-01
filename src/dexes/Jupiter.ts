export async function getPriceFromJupiter(inputMint: string, outputMint: string, amountInSmallestUnits: number): Promise<number | null> {
    try {
        const url = `https://quote-api.jup.ag/v6/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountInSmallestUnits}&onlyDirectRoutes=true`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Jupiter API error: ${response.statusText}`);
        }
        const quoteResponse = await response.json();
        const inAmount = Number(quoteResponse.inAmount);
        const outAmount = Number(quoteResponse.outAmount);
        if (inAmount > 0) {
            return outAmount / inAmount; // price in output per 1 input unit
        }
        return null;
    } catch (error) {
        // Caller should handle retry/logging
        return null;
    }
}
import { tdImageConfigurationError } from '@shared/tdImages';
import type { CatalogResult } from '../data/cards';
import { Alert } from '../ui/Alert';

export function ConfigurationStatus({ result }: { result: CatalogResult }) {
  const imageError = tdImageConfigurationError();
  return (
    <div className="mb-5 grid gap-3">
      {result.errors.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title="Your mission needs a card catalog"
          description={
            <>
              <p className="mb-2">
                Fill the nine entries in <code>src/data/cards.json</code> with names, quantities, reachable
                tier values and hex colors. Play and simulations are disabled until the catalog is valid.
              </p>
              <details>
                <summary className="cursor-pointer">{result.errors.length} configuration issues</summary>
                <ul className="mb-0 list-disc pl-10">
                  {result.errors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </details>
            </>
          }
        />
      )}
      {imageError && <Alert type="info" showIcon title="Illustrative artwork" description={imageError} />}
    </div>
  );
}

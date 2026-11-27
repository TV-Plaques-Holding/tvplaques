import { InMemoryPlaqueRepository } from './PlaqueRepository.js';
import { AzureSqlPlaqueRepository } from './AzureSqlPlaqueRepository.js';

let singletonRepo = null;

export function getRepository() {
  if (!singletonRepo) {
    const connStr = process.env.AZURE_SQL_CONNECTION_STRING;
    singletonRepo = connStr
      ? new AzureSqlPlaqueRepository(connStr)
      : new InMemoryPlaqueRepository();
  }
  return singletonRepo;
}

export function setRepositoryForTesting(repo) {
  singletonRepo = repo;
}

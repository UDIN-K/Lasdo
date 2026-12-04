import { Client, Account } from 'appwrite';

const client = new Client()
  .setEndpoint('https://sgp.cloud.appwrite.io/v1')
  .setProjectId('6b12ee150021c729a656');

export const account = new Account(client);
export { client };
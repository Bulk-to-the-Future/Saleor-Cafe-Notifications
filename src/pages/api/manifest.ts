import { createManifestHandler } from "@saleor/app-sdk/handlers/next";
import { AppManifest } from "@saleor/app-sdk/types";

export default createManifestHandler({
  async manifestFactory({ appBaseUrl }) {
    const manifest: AppManifest = {
      id: "bulkmagic.notification",
      version: "0.0.1",
      name: "BulkMagic Notification App",
      permissions: ["MANAGE_ORDERS"],
      appUrl: appBaseUrl,
      tokenTargetUrl: `${appBaseUrl}/api/register`,
      webhooks: [
        {
          name: "Order Created Notification",
          targetUrl: `${appBaseUrl}/api/webhooks/order-created`,
          asyncEvents: ["ORDER_CREATED"], // Changed from 'events' to 'asyncEvents'
          query: `
            subscription {
              event {
                ... on OrderCreated {
                  order {
                    id
                    created
                    paymentStatus
                    total {
                      gross {
                        amount
                        currency
                      }
                    }
                    lines {
                      quantity
                      unitPrice { 
                        gross { 
                          amount 
                          currency 
                        } 
                        net {
                          amount 
                          currency
                        } 
                      }
                      variant {
                        id
                        name
                        product {
                          id
                          name
                          metadata {
                            key
                            value
                          }
                        }
                      }
                    }
                    user {
                      id
                      email
                      firstName
                    }
                  }
                }
              }
            }
          `,
        },
      ],
    };

    return manifest;
  },
});
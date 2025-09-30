import { SaleorAsyncWebhook } from "@saleor/app-sdk/handlers/next";
import { apl } from "../../../lib/apl"; // Adjust path as needed
import type { NextApiRequest, NextApiResponse } from "next";
import axios from "axios";
import nodemailer from "nodemailer";
import { format } from "date-fns"; // pnpm add date-fns

export const config = {
  api: {
    bodyParser: false,
  },
};

// Updated payload type to reflect Saleor's schema
type OrderCreatedPayload = {
  order: {
    id: string;
    created: string;
    paymentStatus: string;
    total: {
      gross: {
        amount: number;
        currency: string;
      };
    };
    lines: Array<{
      quantity: number;
      unitPrice: {
        gross: {
          amount: number;
          currency: string;
        };
        net: {
          amount: number;
          currency: string;
        };
      };
      variant: {
        id: string;
        name: string;
        pricing: {
          price: {
            gross: {
              amount: number;
              currency: string;
            };
          };
        };
        product: {
          id: string;
          name: string;
          metadata: Array<{ key: string; value: string }>;
        };
      };
    }>;
    user: {
      id: string;
      email: string;
      firstName: string;
    };
  };
};

export const orderCreatedWebhook = new SaleorAsyncWebhook<OrderCreatedPayload>({
  name: "Order Created",
  webhookPath: "api/webhooks/order-created",
  event: "ORDER_CREATED",
  apl,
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
                pricing {
                  price {
                    gross {
                      amount
                      currency
                    }
                  }
                }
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
});

export default orderCreatedWebhook.createHandler(async (req: NextApiRequest, res: NextApiResponse, { payload }) => {
  try {
    const { order } = payload;

    // Extract details
    const orderId = order.id;
    const created = order.created;
    let amount = order.total.gross.amount || 0;
    const currency = order.total.gross.currency;
    const buyerFirstName = order.user.firstName;
    const buyerEmail = order.user.email;

    // Build ordered items
    let orderedItems = "";
    let quantities = "";
    let prices = "";
    let totalQuantity = 0;
    let subtotal = 0;

    order.lines.forEach((line) => {
      const quantity = line.quantity;
      const productName = line.variant.name; // line.variant.product.name;
      const unitPrice = line.unitPrice.gross?.amount || 0;
      const lineAmount = quantity * unitPrice;

      orderedItems += `• ${productName}\n`;
      quantities += `${quantity}\n`;
      prices += `$${lineAmount.toFixed(2)}\n`;

      totalQuantity += quantity;
      subtotal += lineAmount;
    });

    if (amount === 0) amount = subtotal;

    // Format timestamp and pickup time
    const createdDate = new Date(created);
    const timestamp = format(createdDate, "yyyy-MM-dd HH:mm:ss");
    let prepTime = totalQuantity < 9 ? totalQuantity * 5 : 60;
    const pickupTimeDate = new Date(createdDate.getTime() + prepTime * 60000);
    const pickupTime = format(pickupTimeDate, "HH:mm");

    // Send Slack Notification
    const slackMessage = `🚀 *New BulkMagic Order*\n\n` +
      `*Item*                          *Quantity*   *Price*\n` +
      `----                            --------     -----\n` +
      `${orderedItems.replace(/• /g, "")} ${quantities} ${prices}\n\n` +
      `:heavy_check_mark:    Order ID: ${orderId}\n` +
      `:heavy_check_mark:    Placed At: ${timestamp}\n` +
      `:heavy_check_mark:    Buyer: ${buyerFirstName}\n\n` +
      `Please prepare this order for pickup by *${pickupTime}*.\n\n` +
      `Thank you,\n` +
      `BulkMagic Team`;

    // await axios.post(process.env.SLACK_WEBHOOK_URL!, {
    //   channel: process.env.SLACK_CHANNEL,
    //   username: process.env.SLACK_USERNAME,
    //   icon_emoji: process.env.SLACK_ICON_EMOJI,
    //   text: slackMessage,
    // });

    // Send Email Notification
    const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: Number(process.env.EMAIL_PORT),
      secure: false,
      auth: {
        user: process.env.EMAIL_USERNAME,
        pass: process.env.EMAIL_PASSWORD,
      },
      tls: { rejectUnauthorized: false },
    });

    const emailHtml = `
      <html>
        <body>
          <img src="cid:BulkMagicLogo" alt="BulkMagic Logo" style="width: 200px;">

          <h2>New Order Notification</h2>
          <table border="1" cellpadding="5">
            <thead>
              <tr>
                <th>Item</th>
                <th>Quantity</th>
                <th>Unit Price</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              ${order.lines.map((line) => `
                <tr>
                  <td>${line.variant.name}</td>
                  <td>${line.quantity}</td>
                  <td>$${ (line.unitPrice.gross?.amount || 0).toFixed(2) }</td>
                  <td>$${ (line.quantity * (line.unitPrice.gross?.amount || 0)).toFixed(2) }</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <p>Total: $${amount.toFixed(2)} ${currency}</p>
          <p>Order ID: ${orderId}</p>
          <p>Placed At: ${timestamp}</p>
          <p>Buyer: ${buyerFirstName} (${buyerEmail})</p>
          <p>Pickup by: ${pickupTime}</p>
          <p>Thank you,<br>BulkMagic Team</p>
        </body>
      </html>
    `;

    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to: process.env.EMAIL_TO,
      subject: "New Order Notification",
      html: emailHtml,
      attachments: [
        {
          filename: "Bulk_Magic_Logo.png",
          path: "public/BulkMagic-logo/Bulk_Magic_Logo.png",
          cid: "BulkMagicLogo",
        },
      ],
    });

    return res.status(200).json({ status: "success", orderId });
  } catch (error) {
    console.error("Webhook error:", error);
    return res.status(500).json({ status: "error", message: (error as Error).message });
  }
});
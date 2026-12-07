import swaggerJsdoc from "swagger-jsdoc";
import { env } from "./env";

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "CallPay API",
      version: "2.0.0",
      description:
        "CallPay production API — phone OTP auth (2Factor.in), AdMob earnings, logs",
    },
    servers: [
      {
        url: `http://localhost:${env.PORT}`,
        description: "Development server",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Enter your access token",
        },
      },
      schemas: {
        User: {
          type: "object",
          properties: {
            id: { type: "string" },
            firstName: { type: "string" },
            lastName: { type: "string" },
            email: { type: "string", format: "email", nullable: true },
            phone: { type: "string", example: "+919876543210" },
            location: { type: "string" },
            phoneVerified: { type: "boolean" },
            age: { type: "number", nullable: true, example: 24 },
            pointsBalance: { type: "number" },
            lifetimePoints: { type: "number" },
            lifetimeRevenueMicros: { type: "number" },
            lifetimeRevenueCurrency: { type: "string" },
            createdAt: { type: "string", format: "date-time" },
          },
        },
        Error: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string" },
          },
        },
      },
    },
  },
  apis: ["./src/routes/*.ts", "./dist/routes/*.js"],
};

export const swaggerSpec = swaggerJsdoc(options);

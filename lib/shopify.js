export async function checkCustomer(email) {
  const query = `
  {
    customers(first:1, query:"email:${email}") {
      edges { node { id } }
    }
  }`;

  const res = await fetch(
    `https://${process.env.SHOPIFY_STORE_DOMAIN}/admin/api/2024-01/graphql.json`,
    {
      method: "POST",
      headers: {
        "X-Shopify-Access-Token": process.env.SHOPIFY_ACCESS_TOKEN,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ query })
    }
  );

  const json = await res.json();

  // 🔥 DEBUG
  console.log("SHOPIFY RESPONSE:", JSON.stringify(json));

  // ❌ Nếu có lỗi từ Shopify
  if (json.errors) {
    console.error("SHOPIFY GRAPHQL ERROR:", json.errors);
    throw new Error("Shopify API error");
  }

  // ❌ Nếu data null
  if (!json.data || !json.data.customers) {
    console.error("SHOPIFY DATA NULL:", json);
    throw new Error("Invalid Shopify response");
  }

  return json.data.customers.edges.length > 0;
}

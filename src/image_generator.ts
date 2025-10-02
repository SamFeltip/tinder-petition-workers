type Env = {
  AI: Ai;
};

export default {
  async fetch(request: Request, env: Env) {
    if (request.method !== "POST") {
      return new Response("Use POST", { status: 405 });
    }

    const { title: petitionTitle } = await request.json<{ title: string }>();

    if (!petitionTitle) {
      return new Response("petition was invalid shape", { status: 500 });
    }
    console.log({ petitionTitle });

    const aiResponse = await env.AI.run(
      "@cf/stabilityai/stable-diffusion-xl-base-1.0",
      {
        prompt: `a single eye-catching pdf colour print poster for the following petition: ${petitionTitle.substring(
          0,
          50
        )}`,
        negative_prompt:
          "text, logos, painting, busy, poor quality, old fashioned",
        height: 1024,
        width: 768,
      }
    );

    // The response is an ArrayBuffer (image)
    return new Response(aiResponse, {
      headers: {
        "content-type": "image/png",
      },
    });
  },
};

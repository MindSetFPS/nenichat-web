/**
 * @jest-environment jsdom
 *
 * Component test for `DotPattern`.
 *
 * The dots are generated from the container's measured size in the render body,
 * so `getBoundingClientRect` is stubbed to a fixed size and the animation
 * values must stay deterministic (index-seeded, not `Math.random`).
 */
import { cleanup, render } from "@testing-library/react";

import { DotPattern } from "./dot-pattern";

const CONTAINER_SIZE = { width: 32, height: 32 };

beforeAll(() => {
  Element.prototype.getBoundingClientRect = () =>
    ({
      ...CONTAINER_SIZE,
      top: 0,
      left: 0,
      right: CONTAINER_SIZE.width,
      bottom: CONTAINER_SIZE.height,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
});

describe("DotPattern", () => {
  it("renders one dot per grid cell", () => {
    const { container } = render(<DotPattern width={16} height={16} />);

    // 32 / 16 = 2 columns, 32 / 16 = 2 rows
    expect(container.querySelectorAll("circle")).toHaveLength(4);
  });

  it("does not call Math.random while rendering", () => {
    const random = jest.spyOn(Math, "random");

    render(<DotPattern />);

    expect(random).not.toHaveBeenCalled();
  });

  it("renders a gradient-filled dot when glow is enabled", () => {
    const { container } = render(<DotPattern glow />);

    expect(container.querySelector("radialGradient")).not.toBeNull();
    expect(container.querySelector("circle")?.getAttribute("fill")).toMatch(
      /^url\(#.*-gradient\)$/
    );
  });
});

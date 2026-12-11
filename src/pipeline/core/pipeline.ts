export interface PipelineStage<TInput, TOutput> {
  readonly name: string;
  execute(input: TInput): TOutput | Promise<TOutput>;
}

export class PipelineBuilder<TInput, TCurrent> {
  private readonly stages: readonly PipelineStage<unknown, unknown>[];

  constructor(stages: readonly PipelineStage<unknown, unknown>[] = []) {
    this.stages = stages;
  }

  pipe<TNext>(stage: PipelineStage<TCurrent, TNext>): PipelineBuilder<TInput, TNext> {
    return new PipelineBuilder<TInput, TNext>([
      ...this.stages,
      stage as PipelineStage<unknown, unknown>,
    ]);
  }

  async execute(input: TInput): Promise<TCurrent> {
    let current: unknown = input;
    for (const stage of this.stages) {
      current = await stage.execute(current);
    }
    return current as TCurrent;
  }

  build(name = 'Pipeline'): PipelineStage<TInput, TCurrent> {
    return {
      name,
      execute: (input: TInput) => this.execute(input),
    };
  }
}

export function createPipeline<TInput>(): PipelineBuilder<TInput, TInput> {
  return new PipelineBuilder<TInput, TInput>();
}

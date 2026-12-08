import type { ControlTrigger, ProductSpec } from '../types/spec';

export interface UxTransitionResult {
  spec: ProductSpec;
  eventSummary: string;
}

export function triggerControlAction(
  spec: ProductSpec,
  controlId: string,
  trigger: ControlTrigger,
): UxTransitionResult {
  const control = spec.ux.controls.find((c) => c.id === controlId);
  if (!control) {
    return { spec, eventSummary: `未找到控件 ${controlId}` };
  }

  const rule = control.actions.find((a) => a.trigger === trigger) ?? control.actions[0];
  if (!rule) {
    return { spec, eventSummary: `${control.name} 未绑定交互规则` };
  }

  const screens = spec.ux.screen.screens;
  const currentIdx = Math.max(
    0,
    screens.findIndex((s) => s.id === spec.ux.screen.activeScreenId),
  );

  let nextScreenId = spec.ux.screen.activeScreenId;
  let nextLed = { ...spec.ux.led };
  let eventSummary = `${control.name} (${trigger})`;

  if (rule.actionType === 'next-screen' && screens.length > 0) {
    const nextScreen = screens[(currentIdx + 1) % screens.length];
    nextScreenId = nextScreen.id;
    eventSummary = `${control.name} → 切换至「${nextScreen.name}」`;
  } else if (rule.actionType === 'prev-screen' && screens.length > 0) {
    const prevScreen = screens[(currentIdx - 1 + screens.length) % screens.length];
    nextScreenId = prevScreen.id;
    eventSummary = `${control.name} → 返回「${prevScreen.name}」`;
  } else if (rule.actionType === 'goto-screen' && rule.targetScreenId) {
    const target = screens.find((s) => s.id === rule.targetScreenId);
    if (target) {
      nextScreenId = target.id;
      eventSummary = `${control.name} → 跳转至「${target.name}」`;
    }
  } else if (rule.actionType === 'toggle-led') {
    nextLed = {
      ...nextLed,
      enabled: !nextLed.enabled,
      mode: !nextLed.enabled ? 'solid' : 'off',
    };
    eventSummary = `${control.name} → LED ${nextLed.enabled ? '点亮' : '熄灭'}`;
  } else if (rule.actionType === 'cycle-led') {
    const modes: Array<'off' | 'solid' | 'blink'> = ['solid', 'blink', 'off'];
    const nextMode = modes[(modes.indexOf(nextLed.mode) + 1) % modes.length];
    nextLed = {
      ...nextLed,
      enabled: nextMode !== 'off',
      mode: nextMode,
    };
    const labelMap = { solid: '常亮', blink: '闪烁同步中', off: '关闭' };
    eventSummary = `${control.name} → LED 状态切换为「${labelMap[nextMode]}」`;
  }

  return {
    spec: {
      ...spec,
      ux: {
        ...spec.ux,
        led: nextLed,
        screen: {
          ...spec.ux.screen,
          activeScreenId: nextScreenId,
        },
      },
    },
    eventSummary,
  };
}

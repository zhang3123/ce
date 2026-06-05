// WPS 功能区回调。WPS 启动加载本加载项时调用 OnAddinLoad；点击按钮时调用 OnAction。

// 每个 WPS 加载项启动时执行一次。
function OnAddinLoad(ribbonUI) {
  if (typeof window.Application.ribbonUI !== 'object') {
    window.Application.ribbonUI = ribbonUI;
  }
  return true;
}

// 功能区按钮图标。
function GetImage(control) {
  return 'images/icon.svg';
}

// 按钮点击：打开/切换 Office AI 任务窗格。
function OnAction(control) {
  switch (control.Id) {
    case 'btnOpenOfficeAI': {
      const tsId = window.Application.PluginStorage.getItem('office_ai_taskpane_id');
      if (!tsId) {
        const taskpane = window.Application.CreateTaskPane(GetUrlPath() + '/ui/taskpane.html');
        window.Application.PluginStorage.setItem('office_ai_taskpane_id', taskpane.ID);
        taskpane.Visible = true;
      } else {
        const taskpane = window.Application.GetTaskPane(tsId);
        taskpane.Visible = !taskpane.Visible;
      }
      break;
    }
    default:
      break;
  }
  return true;
}

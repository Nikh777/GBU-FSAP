param(
    [string]$FilePath = "C:\Users\nikmi\OneDrive\Desktop\Minor\server\test_exceljs_save.xlsx"
)

$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false

Write-Host "Testing file: $FilePath"

try {
    $wb = $excel.Workbooks.Open($FilePath, 0, $true)
    Write-Host "EXCEL_OPEN_SUCCESS"
    Write-Host "Sheet count: $($wb.Sheets.Count)"
    for ($i = 1; $i -le $wb.Sheets.Count; $i++) {
        $ws = $wb.Sheets.Item($i)
        $pages = $ws.PageSetup.Pages.Count
        Write-Host "Sheet $i : $($ws.Name) -> Print Pages: $pages"
    }
    $wb.Close($false)
} catch {
    Write-Host "EXCEL_OPEN_FAILED: $_"
} finally {
    $excel.Quit()
    [System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null
}
